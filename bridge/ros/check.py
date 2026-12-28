#!/usr/bin/env python3
"""Tries the careful side of flatbot_node.py: does it stop when it should?

    python3 bridge/ros/check.py

The robot is a made-up one in an empty room of 4 x 4 m, on the same topics a real one has, in a few lines and without a simulator. One thing
after another goes wrong with it, and what matters is what arrives at its wheels. Needs ROS 2 and Node, takes about a minute.
"""
import math
import os
import pathlib
import signal
import subprocess
import sys
import threading
import time

import rclpy
from geometry_msgs.msg import TransformStamped, Twist, TwistStamped
from nav_msgs.msg import Odometry
from sensor_msgs.msg import LaserScan
from std_msgs.msg import Bool
from tf2_ros import StaticTransformBroadcaster, TransformBroadcaster

NODE = pathlib.Path(__file__).resolve().parent / "flatbot_node.py"
HALF = 2.0  # metres from the middle of the room to its walls
RAYS = 400
LASTS = 0.7  # seconds without a move that are a stop


def moves(order):
    _, v, w = order
    return abs(v) > 0.02 or abs(w) > 0.1


class Robot:
    """Moves as it is told to, unless `jammed`, and stops by itself for nothing. What it hears is in `orders`: (when, v, w)."""

    def __init__(self):
        self.node = n = rclpy.create_node("robot")
        self.x, self.y, self.yaw, self.v, self.w = -1.5, 0.0, 0.0, 0.0, 0.0
        self.jammed = self.no_scan = self.no_odom = self.touched = False
        self.orders = []
        self.scans = n.create_publisher(LaserScan, "scan", 5)
        self.odoms = n.create_publisher(Odometry, "odom", 5)
        self.bumps = n.create_publisher(Bool, "bumper", 5)
        n.create_subscription(Twist, "cmd_vel", self.hear, 10)
        self.fixed = StaticTransformBroadcaster(n)
        t = TransformStamped()
        t.header.frame_id, t.child_frame_id = "base_link", "laser"
        t.transform.translation.x, t.transform.rotation.w = -0.04, 1.0
        self.fixed.sendTransform(t)
        self.maps = TransformBroadcaster(n)
        self.shift = 0.0  # metres that whoever says where the robot is on the map is off
        n.create_timer(0.02, self.move)
        n.create_timer(0.1, self.look)

    def hear(self, m):
        self.v, self.w = m.linear.x, m.angular.z
        self.orders.append((time.monotonic(), self.v, self.w))

    def move(self):
        if not self.jammed:
            self.yaw += self.w * 0.02
            self.x = max(-1.83, min(1.83, self.x + math.cos(self.yaw) * self.v * 0.02))
            self.y = max(-1.83, min(1.83, self.y + math.sin(self.yaw) * self.v * 0.02))
        self.bumps.publish(Bool(data=self.touched))
        if self.no_odom:
            return
        m = Odometry()
        m.header.stamp = self.node.get_clock().now().to_msg()
        m.header.frame_id, m.child_frame_id = "odom", "base_link"
        m.pose.pose.position.x, m.pose.pose.position.y = self.x, self.y
        m.pose.pose.orientation.z, m.pose.pose.orientation.w = math.sin(self.yaw / 2), math.cos(self.yaw / 2)
        self.odoms.publish(m)
        t = TransformStamped()
        t.header.stamp, t.header.frame_id, t.child_frame_id = m.header.stamp, "map", "odom"
        t.transform.translation.x, t.transform.rotation.w = self.shift, 1.0
        self.maps.sendTransform(t)

    def look(self):
        if self.no_scan:
            return
        m = LaserScan()
        m.header.stamp = self.node.get_clock().now().to_msg()
        m.header.frame_id = "laser"
        m.angle_min, m.angle_increment, m.range_min, m.range_max = -math.pi, math.tau / RAYS, 0.1, 12.0
        x, y = self.x - 0.04 * math.cos(self.yaw), self.y - 0.04 * math.sin(self.yaw)
        for k in range(RAYS):
            a = self.yaw + m.angle_min + k * m.angle_increment
            c, s = math.cos(a), math.sin(a)
            ways = ((HALF - math.copysign(1, d) * p) / max(abs(d), 1e-9) for d, p in ((c, x), (s, y)))
            m.ranges.append(min(ways))
        self.scans.publish(m)


class Try:
    """One start of the node with a robot of its own."""

    def __init__(self, *parameters):
        self.robot = Robot()
        self.alive = True
        self.thread = threading.Thread(target=self.spin)
        self.thread.start()
        given = [a for p in ("bumper_topic:=bumper", *parameters) for a in ("-p", p)]
        self.node = subprocess.Popen(
            [sys.executable, str(NODE), "--ros-args", *given], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
        )

    def spin(self):
        while self.alive:
            rclpy.spin_once(self.robot.node, timeout_sec=0.05)

    def until(self, what, seconds=20.0):
        """How long it took until `what()`, or None if it never came."""
        began = time.monotonic()
        while time.monotonic() < began + seconds:
            if what():
                return time.monotonic() - began
            time.sleep(0.005)
        return None

    def moving(self):
        return bool(self.robot.orders) and moves(self.robot.orders[-1])

    def halt(self, seconds=4.0):
        """How long it still moved from now on, or None if it did not stop. A pause between two moves is no stop: it has to last."""
        began = time.monotonic()
        while time.monotonic() < began + seconds:
            said = list(self.robot.orders)
            first = len(said)
            while first and not moves(said[first - 1]):
                first -= 1
            if first < len(said) and time.monotonic() - max(began, said[first][0]) > LASTS:
                return max(0.0, said[first][0] - began)
            time.sleep(0.005)
        return None

    def ended(self):
        return self.node.poll() is not None

    def close(self):
        if not self.ended():
            self.node.send_signal(signal.SIGINT)
        said = self.node.communicate(timeout=10)[0]
        self.alive = False
        self.thread.join()
        self.robot.node.destroy_node()
        return said


def brain_of(pid):
    """The Node process that belongs to this one, and to nobody else."""
    return int(subprocess.run(["pgrep", "-P", str(pid)], capture_output=True, text=True).stdout.split()[0])


def main():
    rclpy.init()
    failed = []

    def tell(name, good, more):
        print(f"{'ok  ' if good else 'FAIL'} {name}: {more}", flush=True)
        if not good:
            failed.append(name)

    def ms(t):
        return "never" if t is None else f"{1000 * t:.0f} ms"

    # A dry run: it wants to drive, and nothing goes out.
    t = Try()
    wanted = []
    t.robot.node.create_subscription(TwistStamped, "/flatbot/cmd_vel", wanted.append, 10)
    t.until(lambda: any(abs(m.twist.linear.x) > 0.02 for m in wanted))
    drives = any(m.twist.linear.x > 0.02 for m in wanted)
    tell("dry run", drives and not t.robot.orders, f"{len(wanted)} wishes, {len(t.robot.orders)} orders")
    t.close()

    # Slow, and then without a laser, without odometry, with something in front, and without a brain.
    t = Try("dry_run:=false", "max_speed:=0.12", "max_turn:=0.7", "patience:=0.4")
    t.until(t.moving)
    t.until(lambda: len(t.robot.orders) > 160)
    v, w = (max(abs(o[k]) for o in t.robot.orders) for k in (1, 2))
    tell("speed limit", 0.1 < v <= 0.12 + 1e-9 and w <= 0.7 + 1e-9, f"at most {v:.3f} m/s and {w:.3f} rad/s, allowed 0.12 and 0.7")
    for name, switch in (("no laser", "no_scan"), ("no odometry", "no_odom")):
        t.until(t.moving)
        setattr(t.robot, switch, True)
        stop = t.halt()
        setattr(t.robot, switch, False)
        again = t.until(t.moving, 5)
        good = stop is not None and stop < 0.65 and again is not None
        tell(name, good, f"stops after {ms(stop)}, goes on {ms(again)} after it is back")
    t.until(lambda: t.robot.v > 0.05)
    t.robot.touched = True
    stop = t.until(lambda: t.robot.v <= 0, 3)
    t.robot.touched = False
    tell("bumper", stop is not None and stop < 0.3, f"no longer ahead after {ms(stop)}")
    t.until(t.moving)
    os.kill(brain_of(t.node.pid), signal.SIGKILL)
    stop = t.halt()
    end = t.until(t.ended, 5)
    said = t.close()
    good = stop is not None and stop < 0.3 and end is not None and "died" in said
    tell("brain dies", good, f"stops after {ms(stop)}, the node ends with code {t.node.returncode}")

    # A brain that hangs: it is alive and says nothing.
    t = Try("dry_run:=false")
    t.until(t.moving)
    brain = brain_of(t.node.pid)
    os.kill(brain, signal.SIGSTOP)
    stop = t.halt()
    os.kill(brain, signal.SIGCONT)
    again = t.until(t.moving, 5)
    good = stop is not None and stop < 0.5 and again is not None
    tell("brain hangs", good, f"stops after {ms(stop)}, goes on when it is back")

    # Ctrl-C.
    t.until(t.moving)
    t.node.send_signal(signal.SIGINT)
    stop = t.halt()
    t.until(t.ended, 5)
    good = stop is not None and stop < 0.3
    tell("Ctrl-C", good, f"stops after {ms(stop)}, the node ends with code {t.node.returncode}")
    t.close()

    # Whoever says where it is on the map changes his mind.
    t = Try("dry_run:=false", "map_frame:=map")
    t.until(t.moving)
    t.robot.shift = 0.3
    time.sleep(1)
    on = not t.ended()  # that much is a correction
    t.robot.shift = 1.0
    stop = t.halt()
    t.until(t.ended, 5)
    said = t.close()
    good = on and stop is not None and stop < 0.3 and "jumped" in said
    tell("place on the map jumps", good, f"stops after {ms(stop)}, the node ends with code {t.node.returncode}")

    # The wheels refuse.
    t = Try("dry_run:=false")
    t.robot.jammed = True
    end = t.until(t.ended, 40)
    said = t.close()
    tell("wheels that do not turn", end is not None and "do not turn" in said, f"gives up after {ms(end)}")

    rclpy.shutdown()
    print(f"{len(failed)} of 10 failed" if failed else "All as it should be")
    return bool(failed)


if __name__ == "__main__":
    sys.exit(main())
