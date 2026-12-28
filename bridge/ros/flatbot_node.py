#!/usr/bin/env python3
"""One of our brains in the driver's seat of a ROS 2 robot.

    python3 bridge/ros/flatbot_node.py --ros-args --params-file bridge/ros/turtlebot4.yaml            looks and thinks, does not drive
    python3 bridge/ros/flatbot_node.py --ros-args --params-file bridge/ros/turtlebot4.yaml -p dry_run:=false

It listens to the laser and the odometry, asks the brain what to do, and sends wheel speeds. The brain is the file the web page runs, in a
Node process at the other end of a pipe: nothing to build, no port to open, and when either side dies the other one notices at once.
This node is the one that is careful. It stops the wheels whenever the laser, the odometry or the brain has gone quiet, never sends
more speed than it was allowed, and stops the wheels on its way out. Read docs/real-robot.md before you switch dry_run off.
"""
import json
import math
import pathlib
import signal
import subprocess
import sys
import threading
import time

import numpy as np
import rclpy
from geometry_msgs.msg import PoseStamped, TransformStamped, Twist, TwistStamped
from nav_msgs.msg import OccupancyGrid, Odometry, Path
from rcl_interfaces.msg import ParameterDescriptor
from rclpy.clock import Clock, ClockType
from rclpy.executors import ExternalShutdownException, SingleThreadedExecutor
from rclpy.node import Node
from rclpy.qos import DurabilityPolicy, QoSProfile, qos_profile_sensor_data
from rclpy.signals import SignalHandlerOptions
from rclpy.time import Time
from rosidl_runtime_py.utilities import get_message
from sensor_msgs.msg import LaserScan
from tf2_ros import Buffer, TransformBroadcaster, TransformException, TransformListener

BRAIN = pathlib.Path(__file__).resolve().parent.parent / "brain.mjs"
OWN = "flatbot_map"  # the frame of its own map, when it finds its place by itself
REACH = 6.0  # metres: what the laser of our simulated robot sees. A laser that sees less cannot say that there is nothing up to there.
GRACE = 0.15  # seconds an order may outlive its time while the brain is still thinking about the next one
JUMP = 0.5  # metres its place may shift from one moment to the next. More, and whoever tells it has taken it for somewhere else
STUCK = 0.2, 1.5  # metres and radians of orders that have to move it by a tenth of that, or else something holds it

PARAMETERS = {
    # who drives, and what
    "brain": "flatbot",  # or snake, spiral, greedy, bounce, or a brain file of your own: ./my-brain.js
    "seed": 7,
    "dry_run": True,  # think, but do not move
    "radius": 0.17,  # metres, half the width of the robot at its widest
    "height": 0.095,  # metres, up to the highest point
    "brush": 0.15,  # metres from the middle to where it cleans
    "area": 20.0,  # metres each way of the map it starts with; the robot begins in the middle
    "minutes": 90.0,  # then it stops, finished or not
    # how fast. This node sends nothing above it, whatever the brain says
    "max_speed": 0.2,  # m/s
    "max_turn": 1.5,  # rad/s
    # where things are
    "scan_topic": "scan",
    "odom_topic": "odom",
    "cmd_topic": "cmd_vel",
    "stamped": False,  # TwistStamped instead of Twist: TurtleBot 4 and nav2 on Jazzy want it
    "bumper_topic": "",  # std_msgs/Bool, ros_gz_interfaces/Contacts or irobot_create_msgs/HazardDetectionVector
    "base_frame": "base_link",
    "map_frame": "",  # set it to `map` to take the position from whoever publishes that frame: AMCL, slam_toolbox
    "locate": "scan",  # and if nobody does: compare what the laser sees with its own map, or `wheels`: believe the odometry
    "inf_is_free": False,  # a ray without an echo: nothing up to 6 m, or a black sofa? Only a simulator knows
    # how long it goes on without news
    "patience": 0.6,  # seconds without a scan or odometry before the wheels stop
    "node": "node",  # Node 20.12 or newer
}


def yaw_of(q):
    return math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))


def seconds(stamp):
    return stamp.sec + stamp.nanosec * 1e-9


def on_map(frame, pose):
    """A pose by the odometry, told in the frame in which the odometry's own frame lies at `frame`."""
    (x, y, yaw), (px, py, turn) = frame, pose
    c, s = math.cos(yaw), math.sin(yaw)
    return x + c * px - s * py, y + s * px + c * py, yaw + turn


class Brain:
    """The Node process. One question at a time; the answer comes in on a thread of its own and rings the bell."""

    def __init__(self, node, hello, ring):
        self.ring = ring
        self.answers = []
        self.asked = None  # when, as long as there is no answer
        self.alive = True
        # In a session of its own: Ctrl-C should reach this node first, so that the wheels stop before anything else does.
        self.process = subprocess.Popen(
            [node, str(BRAIN)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1, start_new_session=True
        )
        threading.Thread(target=self._listen, daemon=True).start()
        self.ask(hello)

    def _listen(self):
        for line in self.process.stdout:
            self.answers.append(json.loads(line))
            self.ring()
        self.alive = False
        self.ring()

    def ask(self, message):
        self.asked = time.monotonic()
        try:
            self.process.stdin.write(json.dumps(message) + "\n")
        except (BrokenPipeError, ValueError):
            self.alive = False

    def close(self):
        try:
            self.process.stdin.close()
            self.process.wait(2)
        except (OSError, subprocess.TimeoutExpired):
            self.process.kill()


class Flatbot(Node):
    def __init__(self):
        super().__init__("flatbot")
        # `-p max_speed:=1` is a whole number to ROS and should not be an error, so every value is turned into the kind it has above.
        loose = ParameterDescriptor(dynamic_typing=True)
        p = self.p = {n: type(v)(self.declare_parameter(n, v, loose).value) for n, v in PARAMETERS.items()}
        if not (0 < p["max_speed"] and 0 < p["max_turn"] and 0.05 < p["radius"] < 1 and 0 < p["brush"] <= p["radius"]):
            raise ValueError("max_speed and max_turn have to be above 0, radius in metres and brush no more than radius")
        self.over = None  # why it has ended
        self.odom = self.scan = None  # the newest message as (stamp, when it came, what is in it)
        self.fresh = False  # a scan the brain has not seen
        self.bump = None
        self.order = (0.0, 0.0)
        self.until = -math.inf  # when the order is spent, in the time of the odometry
        self.began = None
        self.place = None  # how the frame of the odometry last lay on the map, if somebody else tells
        self.rest = None  # where it last was seen to move from, and how much it has been told to move since
        self.jams = 0
        self.held = None  # why it stands still at the moment
        self.shown = self.told = 0.0
        self.cleaned = 0.0

        self.tf = Buffer()
        self.tf_listener = TransformListener(self.tf, self)
        self.tf_out = TransformBroadcaster(self)
        self.wheels = self.create_publisher(TwistStamped if p["stamped"] else Twist, p["cmd_topic"], 10)
        self.wish = self.create_publisher(TwistStamped, "~/cmd_vel", 10)  # what it wants, dry run or not
        stays = QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL)
        self.map = self.create_publisher(OccupancyGrid, "~/map", stays)
        self.way = self.create_publisher(Path, "~/way", 1)
        self.create_subscription(LaserScan, p["scan_topic"], self._on_scan, qos_profile_sensor_data)
        self.create_subscription(Odometry, p["odom_topic"], self._on_odom, qos_profile_sensor_data)
        self.bumper = None

        bell = self.create_guard_condition(self._on_answer)
        self.brain = Brain(
            p["node"],
            {
                "brain": p["brain"],
                "seed": p["seed"],
                "robot": {"radius": p["radius"], "height": p["height"], "brush": p["brush"]},
                "top": {"v": p["max_speed"], "w": p["max_turn"]},
                "size": p["area"],
                "locate": "perfect" if p["map_frame"] else p["locate"],
                "careful": bool(p["map_frame"]),  # AMCL and its like are right to a few centimetres, not to the millimetre
            },
            bell.trigger,
        )
        # Not the ROS clock: a watchdog has to go on when the simulator, or whoever tells the time, has stopped.
        steady = Clock(clock_type=ClockType.STEADY_TIME)
        self.create_timer(0.01, self._think, clock=steady)
        self.create_timer(0.05, self._watch, clock=steady)
        self.get_logger().info(
            f"{p['brain']}, {200 * p['radius']:.0f} cm wide, at most {p['max_speed']} m/s and {p['max_turn']} rad/s"
        )
        if p["dry_run"]:
            self.get_logger().warning(
                f"Dry run: nothing is sent to {self.wheels.topic_name}. Watch ~/map and ~/way in rviz2, push the robot about, and add "
                "-p dry_run:=false once the map looks like the room"
            )

    # ---------- what comes in ----------
    def _on_odom(self, m):
        q = m.pose.pose
        self.odom = (seconds(m.header.stamp), time.monotonic(), (q.position.x, q.position.y, yaw_of(q.orientation)))
        self.odom_frame = m.header.frame_id

    def _on_scan(self, m):
        self.scan = (seconds(m.header.stamp), time.monotonic(), m)
        self.fresh = True

    def _on_bump(self, m):
        """True or an angle to the left of straight ahead, None when nothing touches it."""
        kind = type(m).__name__
        if kind == "Bool":
            hit = True if m.data else None
        elif kind == "Contacts":
            hit = True if m.contacts else None
        else:  # HazardDetectionVector: a bump, wheels that stall against something, or a step down, which is just as good a reason to stop
            hit = None
            for d in m.detections:
                if d.type in (d.BUMP, d.CLIFF, d.STALL):
                    side = d.header.frame_id
                    hit = 0.8 if "left" in side else -0.8 if "right" in side else 0.0
                elif d.type == d.WHEEL_DROP:
                    self._end("A wheel hangs in the air: somebody has picked the robot up, or it has driven off an edge")
        if hit is not None:
            self.bump = hit

    def _find_bumper(self):
        """Its type is whatever is published there, so it can only be asked for once somebody publishes."""
        topic = self.p["bumper_topic"]
        name = self.resolve_topic_name(topic)
        types = dict(self.get_topic_names_and_types()).get(name)
        if types:
            self.bumper = self.create_subscription(get_message(types[0]), topic, self._on_bump, qos_profile_sensor_data)

    # ---------- what goes to the brain ----------
    def _now(self):
        """Seconds in the time of the odometry. Between two messages it runs on by itself, so no /clock is needed in a simulator."""
        stamp, came, _ = self.odom
        return stamp + min(0.2, time.monotonic() - came)

    def _quiet(self):
        """Who has not been heard of for too long."""
        now, patience = time.monotonic(), self.p["patience"]
        for name, last in (("odometry", self.odom), ("laser", self.scan)):
            if last is None or now - last[1] > patience:
                return name
        return None

    def _think(self):
        """The next question, as soon as the last order is spent."""
        if self.over or self.brain.asked is not None or self._quiet():
            return
        now = self._now()
        if now < self.until:
            return
        message = self._senses()
        if message is None:
            return
        self.until = max(self.until, now - 0.1)  # a little late is made up for, a lot is not
        self.brain.ask(message)

    def _jammed(self, pose):
        """The wheels were told to turn and do not: a base that refuses, a thread around the axle, a wall and no bumper to feel it with."""
        if self.rest is None:
            self.rest = [pose, 0.0, 0.0]
        (x, y, yaw), far, turn = self.rest
        turned = abs(math.remainder(pose[2] - yaw, math.tau))
        if math.hypot(pose[0] - x, pose[1] - y) > STUCK[0] / 10 or turned > STUCK[1] / 10:
            self.rest = None
            self.jams = 0
        elif far > STUCK[0] or turn > STUCK[1]:
            self.rest = None
            self.jams += 1
            return True
        return False

    def _senses(self):
        stamp, _, pose = self.asked_at = self.odom
        if not self.p["dry_run"] and self._jammed(pose):
            if self.jams >= 5:
                self._end("The wheels do not turn, whatever it tries")
                return None
            self.bump = math.pi if self.order[0] < 0 else 0.0  # to the brain that is a bump like any other
        out = {"t": stamp, "odom": pose, "bump": self.bump}
        try:
            if self.p["map_frame"]:
                where = self.tf.lookup_transform(self.p["map_frame"], self.odom_frame, Time()).transform
                last, self.place = self.place, (where.translation.x, where.translation.y, yaw_of(where.rotation))
                out["pose"] = on_map(self.place, pose)
                if last and math.dist(out["pose"][:2], on_map(last, pose)[:2]) > JUMP:
                    self._end("Its place on the map has jumped by more than half a metre: whoever tells it has lost the robot")
                    return None
            if self.fresh:
                out["scan"] = self._rays()
        except TransformException as e:
            self._hold(f"no transform yet: {e}")
            return None
        self.fresh = False
        self.bump = None
        if time.monotonic() - self.shown > 2:
            self.shown = time.monotonic()
            out["show"] = True
        return out

    def _rays(self):
        stamp, _, m = self.scan
        eye = self.tf.lookup_transform(self.p["base_frame"], m.header.frame_id, Time()).transform
        if eye.rotation.x**2 + eye.rotation.y**2 > 0.5:
            raise TransformException("the laser hangs upside down, which this node cannot undo")
        r = np.asarray(m.ranges, float)
        good = np.isfinite(r) & (r >= m.range_min) & (r <= m.range_max)
        nothing = (r > m.range_max) & (self.p["inf_is_free"] and m.range_max >= REACH)
        return {
            "t": stamp,
            "from": m.angle_min,
            "step": m.angle_increment,
            "dt": m.time_increment,
            "at": (eye.translation.x, eye.translation.y, yaw_of(eye.rotation)),
            "r": [round(d, 4) if ok else -1 if far else None for d, ok, far in zip(r.tolist(), good, nothing)],
        }

    # ---------- what comes back ----------
    def _on_answer(self):
        while self.brain.answers:
            a = self.brain.answers.pop(0)
            self.brain.asked = None
            if a.get("ready"):
                continue
            if a.get("error"):
                return self._end(f"The brain gave up: {a['error']}")
            if a.get("done"):
                return self._end(f"Done: {a.get('outcome') or 'the brain has finished'}", True)
            self.order = (a["v"], a["w"])
            if self.began is None and a["phase"] != "waiting":
                self.began = self._now()
            self.until += a["for"]
            if self.rest:
                self.rest[1] += abs(a["v"]) * a["for"]
                self.rest[2] += abs(a["w"]) * a["for"]
            self.phase, self.cleaned = a["phase"], a.get("m2", 0.0)
            if "at" in a and not self.p["map_frame"]:
                self._place(a["at"])
            if "map" in a:
                self._show(a["map"])
            self._watch()
        if not self.brain.alive:
            self._end("The brain has died")

    def _watch(self):
        """Twenty times a second and after every answer: is it still right to drive? Sends the order, or a stop."""
        if self.over:
            return self._send(0.0, 0.0)
        if self.p["bumper_topic"] and self.bumper is None:
            self._find_bumper()
        quiet = self._quiet()
        thinking = self.brain.asked and time.monotonic() - self.brain.asked
        if quiet:
            self._hold(f"waiting for the {quiet}")
        elif thinking and thinking > 10:
            return self._end("The brain has not answered for ten seconds")
        elif self._now() > self.until + GRACE:
            self._hold(self.held if self.began is None else "the brain is still thinking")
        else:
            self.held = None
            self._send(*self.order)
        if self.began is not None and self.odom:
            took = self._now() - self.began
            if took > self.p["minutes"] * 60:
                self._end(f"Stopped after {self.p['minutes']:.0f} minutes")
            elif took - self.told > 30:
                self.told = took
                self.get_logger().info(f"{took / 60:.1f} min, {self.phase}, about {self.cleaned:.1f} m2 swept")

    def _hold(self, why):
        self._send(0.0, 0.0)
        if why and why != self.held and "thinking" not in why:
            self.get_logger().warning(f"Standing still: {why}")
        self.held = why

    def _send(self, v, w):
        """The only place where anything goes to the wheels."""
        most = max(1.0, abs(v) / self.p["max_speed"], abs(w) / self.p["max_turn"])
        v, w = v / most, w / most
        if not (math.isfinite(v) and math.isfinite(w)):
            v = w = 0.0
        stamped = TwistStamped()
        stamped.header.stamp = self.get_clock().now().to_msg()
        stamped.header.frame_id = self.p["base_frame"]
        stamped.twist.linear.x, stamped.twist.angular.z = v, w
        self.wish.publish(stamped)
        if not self.p["dry_run"]:
            self.wheels.publish(stamped if self.p["stamped"] else stamped.twist)

    def _end(self, why, well=False):
        if not self.over:
            self.over = (why, well)
            (self.get_logger().info if well else self.get_logger().error)(why)
        self._send(0.0, 0.0)

    # ---------- for people to look at ----------
    def _place(self, at):
        """Where it thinks it is on its own map, told the way AMCL does: how the frame of the odometry lies in the frame of the map."""
        stamp, _, (x, y, yaw) = self.asked_at
        turn = at[2] - yaw
        t = TransformStamped()
        t.header.stamp = Time(seconds=stamp).to_msg()
        t.header.frame_id, t.child_frame_id = OWN, self.odom_frame
        t.transform.translation.x = at[0] - math.cos(turn) * x + math.sin(turn) * y
        t.transform.translation.y = at[1] - math.sin(turn) * x - math.cos(turn) * y
        t.transform.rotation.z, t.transform.rotation.w = math.sin(turn / 2), math.cos(turn / 2)
        self.tf_out.sendTransform(t)

    def _show(self, m):
        frame = self.p["map_frame"] or OWN
        stamp = self.get_clock().now().to_msg()
        grid = OccupancyGrid()
        grid.header.frame_id, grid.header.stamp = frame, stamp
        grid.info.resolution, grid.info.width, grid.info.height = m["cell"], m["nx"], m["ny"]
        grid.info.origin.position.x, grid.info.origin.position.y = m["x"], m["y"]
        grid.data = np.repeat(m["cells"][::2], m["cells"][1::2]).astype(np.int8).tolist()
        self.map.publish(grid)
        way = Path()
        way.header = grid.header
        for x, y in m["way"]:
            p = PoseStamped()
            p.header = grid.header
            p.pose.position.x, p.pose.position.y, p.pose.orientation.w = x, y, 1.0
            way.poses.append(p)
        self.way.publish(way)


def main():
    # Our own handler: the wheels have to stop while there still is a connection to say so.
    rclpy.init(signal_handler_options=SignalHandlerOptions.NO)
    node = Flatbot()
    for s in (signal.SIGINT, signal.SIGTERM):
        signal.signal(s, lambda *_: node._end("Asked to stop"))
    executor = SingleThreadedExecutor()
    executor.add_node(node)
    try:
        while not node.over:
            executor.spin_once(timeout_sec=0.1)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        # Said more than once: a message to a robot over radio may get lost.
        for _ in range(10):
            node._send(0.0, 0.0)
            time.sleep(0.02)
        node.brain.close()
        node.destroy_node()
        rclpy.shutdown()
    return 0 if node.over and node.over[1] else 1


if __name__ == "__main__":
    sys.exit(main())
