"""The vacuum's body in MuJoCo, at the far end of a pipe: two driven wheels with contact, a shell that bumps, a ring of rays.

    python body.py flat.xml        flat.xml is what `node tools/export.mjs <flat> --format mujoco` makes

It has no ideas of its own. It reads one line, does what it says, and writes one line about how things are now; bridge/README.md
has the words. tools/drive.mjs starts it, so there is rarely a reason to run it by hand.
"""
import json
import math
import sys

import mujoco
import numpy as np

SEES = np.array([1, 1, 1, 0, 1, 1], np.uint8)  # the shell is in group 3: the laser looks out over it

# The motors of the scene are springy: when the tyres scrub in a turn they fall behind by some per cent. The computer in a robot's base
# counts the ticks of its wheels and makes up for that, so this one does too. A wheel that is held fast is not owed for ever.
CATCH_UP, OWED = 20.0, 0.1  # 1/s, radians


class Body:
    def __init__(self, path):
        m = self.m = mujoco.MjModel.from_xml_path(path)
        self.d = mujoco.MjData(m)
        self.vacuum = m.body("vacuum").id
        self.shell = m.geom("shell").id
        self.eye = m.site("lidar").id
        # The size of the wheels and how far apart they are, read from the scene, so that there is one place where it is written.
        left = m.body("left_wheel")
        self.half = left.pos[1]
        self.tyre = m.geom_size[left.geomadr[0]][0]
        self.turns = [m.joint(f"{side}_wheel").qposadr[0] for side in ("left", "right")]
        self.at_rest = m.key_qpos[0].copy() if m.nkey else self.d.qpos.copy()
        self.late = 0.0  # seconds asked for and not yet simulated, always less than one step
        self.put(None)

    def put(self, pose):
        """Set it down somewhere, standing still."""
        mujoco.mj_resetData(self.m, self.d)
        self.d.qpos[:] = self.at_rest
        if pose is not None:
            x, y, yaw = pose
            self.d.qpos[:2] = x, y
            self.d.qpos[3:7] = math.cos(yaw / 2), 0, 0, math.sin(yaw / 2)
        mujoco.mj_forward(self.m, self.d)
        self.odom = np.array(self.pose())
        self.rolled = self.d.qpos[self.turns].copy()
        self.due = self.rolled.copy()  # how far the wheels should have turned by now
        self.bump = None

    def pose(self):
        x, y = self.d.qpos[:2]
        w, i, j, k = self.d.qpos[3:7]
        return x, y, math.atan2(2 * (w * k + i * j), 1 - 2 * (j * j + k * k))

    def drive(self, v, w, seconds):
        """Turn the wheels at these speeds for a while: metres and radians a second, positive is ahead and to the left."""
        m, d = self.m, self.d
        speed = np.array([v - w * self.half, v + w * self.half]) / self.tyre
        self.bump = None
        self.late += seconds
        while self.late > m.opt.timestep / 2:
            self.late -= m.opt.timestep
            self.due += speed * m.opt.timestep
            owed = np.clip(self.due - d.qpos[self.turns], -OWED, OWED)
            self.due = d.qpos[self.turns] + owed
            d.ctrl[:] = speed + owed * CATCH_UP
            mujoco.mj_step(m, d)
            self._feel()
        self._count()

    def _feel(self):
        """Where on the shell something presses, as an angle to the left of straight ahead."""
        d = self.d
        if not d.ncon:
            return
        for k in np.flatnonzero((d.contact.geom == self.shell).any(axis=1)):
            x, y, yaw = self.pose()
            px, py = d.contact.pos[k][:2]
            self.bump = math.remainder(math.atan2(py - y, px - x) - yaw, math.tau)

    def _count(self):
        """What the wheels say about the way so far. They do not know when they slip."""
        now = self.d.qpos[self.turns].copy()
        left, right = (now - self.rolled) * self.tyre
        self.rolled = now
        ahead, turn = (left + right) / 2, (right - left) / (2 * self.half)
        x, y, yaw = self.odom
        self.odom[:] = x + ahead * math.cos(yaw + turn / 2), y + ahead * math.sin(yaw + turn / 2), yaw + turn

    def look(self, start, rays, reach):
        """One turn of the laser, counterclockwise from `start`. Metres, -1 where there is nothing within reach."""
        yaw = self.pose()[2]
        a = yaw + start + np.arange(rays) * (math.tau / rays)
        ways = np.stack([np.cos(a), np.sin(a), np.zeros(rays)], axis=1).ravel()
        hit, far = np.zeros(rays, np.int32), np.zeros(rays)
        # Where the laser is now, not where it was when the last step began.
        mujoco.mj_kinematics(self.m, self.d)
        eye = self.d.site_xpos[self.eye]
        mujoco.mj_multiRay(self.m, self.d, eye, ways, SEES, 1, self.vacuum, hit, far, None, rays, reach)
        far[(hit < 0) | (far > reach)] = -1
        return {"from": start, "step": math.tau / rays, "r": [round(r, 5) for r in far.tolist()]}


def main(path):
    body = Body(path)
    for line in sys.stdin:
        say = json.loads(line)
        if "put" in say:
            body.put(say["put"])
        elif "v" in say:
            body.drive(say["v"], say["w"], say.get("for", 0.05))
        tell = {"t": round(body.d.time, 4), "pose": body.pose(), "odom": body.odom.tolist(), "bump": body.bump}
        if say.get("look") is not None:
            tell["scan"] = body.look(say["look"], say.get("rays", 360), say.get("reach", 6.0))
        print(json.dumps(tell), flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1].startswith("-"):
        sys.exit(__doc__)
    main(sys.argv[1])
