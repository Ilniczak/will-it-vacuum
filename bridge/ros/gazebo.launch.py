"""One whole mission in Gazebo Harmonic, with nothing to set up by hand:

    ros2 launch bridge/ros/gazebo.launch.py flat:=plans/studio.json out:=runs/studio
    ros2 launch bridge/ros/gazebo.launch.py flat:=random:3 out:=runs/three amcl:=true

It makes the world with tools/export.mjs, puts the vacuum in its dock, and lets one of our brains drive it through flatbot_node.py, over the
same topics a real robot has. When the brain has finished everything stops, and out/truth.jsonl says where the robot really was:

    node tools/drive.mjs score plans/studio.json runs/studio/truth.jsonl

flat    a plan or random:<number>
out     a folder for the world, the map and truth.jsonl
brain   flatbot, or another one, or a file
amcl    true: nav2's AMCL says where the robot is, on the map that was exported with the world. false: the brain has to find out by itself
gui     true opens Gazebo's window
photos  a camera above the flat takes a picture every so many seconds and puts it in out/photos. 0 for none
"""
import math
import pathlib
import re
import subprocess

import yaml
from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, ExecuteProcess, IncludeLaunchDescription, OpaqueFunction
from launch.actions import RegisterEventHandler, SetEnvironmentVariable, Shutdown
from launch.event_handlers import OnProcessExit
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SHELL = '<collision name="caster">'
BUMPER = """<sensor name="bumper" type="contact">
        <contact><collision>shell</collision><topic>bumper</topic></contact>
        <update_rate>20</update_rate>
      </sensor>
      """
# And somebody has to know where it really is. This goes to witness.py, for the score, and to nobody else.
TRUTH = """<plugin filename="gz-sim-odometry-publisher-system" name="gz::sim::systems::OdometryPublisher">
      <odom_frame>world</odom_frame>
      <robot_base_frame>vacuum</robot_base_frame>
      <odom_publish_frequency>20</odom_publish_frequency>
      <odom_topic>truth</odom_topic>
      <tf_topic>unused</tf_topic>
      <dimensions>3</dimensions>
    </plugin>
  </model>"""
# Looks straight down from high up, so that no wall hides the robot, and keeps its pictures.
CAMERA = """<model name="photographer">
      <static>true</static>
      <pose>{pose}</pose>
      <link name="link">
        <sensor name="camera" type="camera">
          <update_rate>{rate}</update_rate>
          <always_on>true</always_on>
          <topic>photos</topic>
          <camera>
            <horizontal_fov>0.45</horizontal_fov>
            <image><width>1280</width><height>960</height></image>
            <save enabled="true"><path>{folder}</path></save>
          </camera>
        </sensor>
      </link>
    </model>
  </world>"""
TOPICS = [
    "/clock@rosgraph_msgs/msg/Clock[gz.msgs.Clock",
    "/scan@sensor_msgs/msg/LaserScan[gz.msgs.LaserScan",
    "/odom@nav_msgs/msg/Odometry[gz.msgs.Odometry",
    "/tf@tf2_msgs/msg/TFMessage[gz.msgs.Pose_V",
    "/bumper@ros_gz_interfaces/msg/Contacts[gz.msgs.Contacts",
    "/cmd_vel@geometry_msgs/msg/Twist]gz.msgs.Twist",
    "/truth@nav_msgs/msg/Odometry[gz.msgs.Odometry",
]


def setup(context):
    names = ("flat", "out", "brain", "amcl", "gui", "photos", "lidar_height")
    arg = {name: LaunchConfiguration(name).perform(context) for name in names}
    out, amcl = pathlib.Path(arg["out"]).resolve(), arg["amcl"] == "true"
    subprocess.run(
        ["node", ROOT / "tools/export.mjs", arg["flat"], "--format", "all", "--out", out], check=True, stdout=subprocess.DEVNULL
    )
    # The dock, from the notes that come with the world.
    notes = (out / "gazebo/README.txt").read_text()
    x, y, z, w = re.search(r"position: {x: ([^,]+), y: ([^}]+)}, orientation: {z: ([^,]+), w: ([^}]+)}", notes).groups()
    yaw = 2 * math.atan2(float(z), float(w))
    # The exported vacuum has no bumper. A real one has, so this copy gets one: whatever touches its shell is told on /bumper.
    vacuum = out / "gazebo/vacuum_with_bumper.sdf"
    plain = (out / "gazebo/vacuum.sdf").read_text()
    vacuum.write_text(plain.replace(SHELL, BUMPER + SHELL, 1).replace("</model>", TRUTH, 1))
    world, topics = out / "gazebo/flat.sdf", [*TOPICS]
    if float(arg["photos"]) > 0:
        scene = world.read_text()
        # Over the middle of what Gazebo's own window shows.
        cx, cy, cz, _, tilt, turn = map(float, re.search(r"<camera_pose>([^<]+)</camera_pose>", scene)[1].split())
        ahead = cz / math.tan(tilt)
        above = f"{cx + ahead * math.cos(turn)} {cy + ahead * math.sin(turn)} {2.5 * math.hypot(cz, ahead)} 0 1.5708 {turn}"
        camera = CAMERA.format(pose=above, rate=1 / float(arg["photos"]), folder=out / "photos")
        world = out / "gazebo/flat_with_camera.sdf"
        world.write_text(scene.replace("</world>", camera, 1))
        topics.append("/photos@sensor_msgs/msg/Image[gz.msgs.Image")  # it only looks while somebody listens

    flatbot = ExecuteProcess(
        cmd=["python3", HERE / "flatbot_node.py", "--ros-args", "-p", "dry_run:=false", "-p", f"brain:={arg['brain']}"]
        + ["-p", "max_speed:=0.35", "-p", "max_turn:=2.6", "-p", "bumper_topic:=bumper", "-p", "inf_is_free:=true"]
        + ["-p", "base_frame:=base_footprint", "-p", "patience:=2.0"]
        + (["-p", "map_frame:=map"] if amcl else []),
        output="screen",
    )
    still = {"package": "tf2_ros", "executable": "static_transform_publisher"}
    todo = [
        # Fast DDS talks through shared memory on one machine. On a busy one a listener went deaf after three minutes. This does not.
        SetEnvironmentVariable("FASTDDS_BUILTIN_TRANSPORTS", "UDPv4"),
        ExecuteProcess(
            cmd=["gz", "sim", "-r", world] + ([] if arg["gui"] == "true" else ["-s", "--headless-rendering"])
        ),
        Node(package="ros_gz_bridge", executable="parameter_bridge", arguments=topics),
        Node(**still, arguments=["--frame-id", "base_footprint", "--child-frame-id", "base_link"]),
        Node(**still, arguments=["--z", arg["lidar_height"], "--frame-id", "base_link", "--child-frame-id", "lidar"]),
        Node(
            package="ros_gz_sim",
            executable="create",
            arguments=["-world", "flat", "-file", str(vacuum), "-name", "vacuum"]
            + ["-x", x, "-y", y, "-Y", str(yaw)],
        ),
        ExecuteProcess(cmd=["python3", HERE / "witness.py", out / "truth.jsonl"]),
        flatbot,
        RegisterEventHandler(OnProcessExit(target_action=flatbot, on_exit=[Shutdown(reason="the brain has finished")])),
    ]
    if amcl:
        # nav2's own settings, but for two things: where the robot stands at the beginning, and how a scan is weighed. On one recorded drive of
        # 72 m AMCL 1.3.14 ended a metre off with `likelihood_field`, its default, and 3 cm off with `likelihood_field_prob`. Even that has
        # lost the robot once, see README.md.
        nav2 = pathlib.Path(get_package_share_directory("nav2_bringup"))
        settings = yaml.safe_load((nav2 / "params/nav2_params.yaml").read_text())
        start = {"x": float(x), "y": float(y), "z": 0.0, "yaw": yaw}
        settings["amcl"]["ros__parameters"].update(
            set_initial_pose=True, initial_pose=start, laser_model_type="likelihood_field_prob"
        )
        (out / "nav2.yaml").write_text(yaml.safe_dump(settings))
        todo.append(
            IncludeLaunchDescription(
                PythonLaunchDescriptionSource(str(nav2 / "launch/localization_launch.py")),
                launch_arguments={
                    "map": str(out / "ros2/flat.yaml"),
                    "params_file": str(out / "nav2.yaml"),
                    "use_sim_time": "true",
                }.items(),
            )
        )
    return todo


def generate_launch_description():
    return LaunchDescription(
        [
            DeclareLaunchArgument("flat", default_value=str(ROOT / "plans/studio.json")),
            DeclareLaunchArgument("out", description="a folder for the world and the results"),
            DeclareLaunchArgument("brain", default_value="flatbot"),
            DeclareLaunchArgument("amcl", default_value="false"),
            DeclareLaunchArgument("gui", default_value="false"),
            DeclareLaunchArgument("photos", default_value="0"),
            DeclareLaunchArgument("lidar_height", default_value="0.08"),
            OpaqueFunction(function=setup),
        ]
    )
