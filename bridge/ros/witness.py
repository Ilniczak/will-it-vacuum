#!/usr/bin/env python3
"""Writes down where the robot in Gazebo really is, a line of JSON for every message on /truth: [seconds, x, y, yaw].

    python3 bridge/ros/witness.py truth.jsonl

For scoring only: `node tools/drive.mjs score <flat> truth.jsonl`. The brain and flatbot_node.py know nothing of it.
"""
import json
import math
import sys

import rclpy
from nav_msgs.msg import Odometry


def main(path):
    rclpy.init()
    node = rclpy.create_node("witness")
    with open(path, "w", buffering=1) as out:

        def write(m):
            at, q = m.pose.pose.position, m.pose.pose.orientation
            t = m.header.stamp.sec + m.header.stamp.nanosec * 1e-9
            yaw = math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z))
            out.write(json.dumps([round(v, 4) for v in (t, at.x, at.y, yaw)]) + "\n")

        node.create_subscription(Odometry, "truth", write, 50)
        try:
            rclpy.spin(node)
        except (KeyboardInterrupt, rclpy.executors.ExternalShutdownException):
            pass


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1].startswith("-"):
        sys.exit(__doc__)
    main(sys.argv[1])
