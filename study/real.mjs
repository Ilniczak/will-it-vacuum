#!/usr/bin/env node
// Measures the position errors of real systems from public files and writes them to study/real.json, for the figures of the study.
// Fetches about 60 MB once, into study/tracks/ (or the folder named by FLATBOT_TRACKS); nothing of it is committed.
//
//   node study/real.mjs            measure
//   node study/real.mjs --sums     print the checksums of the files instead, for adding new ones to real-files.json
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { LAGS } from './metrics.js'
import { median } from './stats.js'
import { json } from './tables.js'
import { lasting, read } from './tracks.js'

const HERE = import.meta.dirname,
  FOLDER = process.env.FLATBOT_TRACKS || path.join(HERE, 'tracks'),
  RAW = 'https://raw.githubusercontent.com/',
  // A commit cannot change, so neither can what these addresses give.
  RPG = `${RAW}uzh-rpg/rpg_trajectory_evaluation/8c8ceec55c5c5094a6494208cfc5f54afe0bbc4d/results/`,
  EVO = `${RAW}MichaelGrupp/evo/d50976ebc62cbcc8c962b1137ac02fb7e903b914/test/data/`,
  SUMS = path.join(HERE, 'real-files.json')

const euroc = (set, kind, sequences, file) =>
  sequences.map((s) => ({
    group: {
      vio_mono: 'camera and gyroscope',
      vio_stereo: 'two cameras and gyroscope',
      vislam_rp: 'camera, gyroscope and map'
    }[kind],
    run: `EuRoC ${s}`,
    near: 0.3,
    believed: `${RPG}${set}/laptop/${kind}/laptop_${kind}_${s}/${file}`,
    real: `${RPG}${set}/laptop/${kind}/laptop_${kind}_${s}/stamped_groundtruth.txt`
  }))
const FEW = ['MH_01', 'MH_03', 'MH_05', 'V2_01', 'V2_02', 'V2_03'],
  ALL = ['MH_01', 'MH_02', 'MH_03', 'MH_04', 'MH_05', 'V1_01', 'V1_02', 'V1_03', 'V2_01', 'V2_02', 'V2_03']
const RUNS = [
  ...euroc('euroc_mono_stereo', 'vio_mono', FEW, 'stamped_traj_estimate.txt'),
  ...euroc('euroc_mono_stereo', 'vio_stereo', FEW, 'stamped_traj_estimate.txt'),
  ...euroc('euroc_vislam_mono', 'vislam_rp', ALL, 'stamped_traj_estimate0.txt'),
  ...['ORB', 'SPTAM'].map((name) => ({
    group: `car, ${name === 'ORB' ? 'ORB-SLAM' : 'S-PTAM'}`,
    run: 'KITTI 00',
    near: 3, // a car does not come within 30 cm of its old track
    believed: `${EVO}KITTI_00_${name}.txt`,
    real: `${EVO}KITTI_00_gt.txt`,
    times: `${EVO}KITTI_00_gt_times.txt`
  })),
  {
    group: 'handheld, ORB-SLAM',
    run: 'TUM fr2 desk',
    near: 0.3,
    believed: `${EVO}fr2_desk_ORB.txt`,
    real: `${EVO}fr2_desk_groundtruth.txt`
  }
]

const sums = JSON.parse(await readFile(SUMS, 'utf8').catch(() => '{}')),
  fresh = {},
  listing = process.argv.includes('--sums'),
  sum = (data) => createHash('sha256').update(data).digest('hex')
// Every sequence has the same truth in several folders, so files are kept by what is in them.
async function fetched(url) {
  const name = url.slice(RAW.length),
    known = sums[name]
  if (known) {
    const kept = await readFile(path.join(FOLDER, known)).catch(() => null)
    if (kept && sum(kept) === known) return kept.toString()
  } else if (!listing) throw new Error(`${name} has no checksum in real-files.json`)
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${url} answers ${answer.status}`)
  const data = Buffer.from(await answer.arrayBuffer()),
    is = sum(data)
  if (known && is !== known) throw new Error(`${url} is not the file it should be`)
  fresh[name] = is
  await mkdir(FOLDER, { recursive: true })
  await writeFile(path.join(FOLDER, is), data)
  return data.toString()
}

const runs = []
for (const { group, run, near, believed, real, times } of RUNS) {
  const t = times && (await fetched(times)),
    r = lasting(read(await fetched(believed), t), read(await fetched(real), t), near)
  runs.push({ group, run, near, ...r })
  console.log(
    `${group}, ${run}: off by ${(100 * r.ate).toFixed(1)} cm, ${(100 * r.memory[0]).toFixed(1)} % left after 0.2 s, repeats ${r.repeats?.toFixed(2) ?? 'unknown'}`
  )
}
if (listing) await writeFile(SUMS, JSON.stringify({ ...sums, ...fresh }, null, 1) + '\n')
const groups = [...new Set(runs.map((r) => r.group))].map((group) => {
  const own = runs.filter((r) => r.group === group),
    middle = (list) => (list.filter((v) => v !== null).length ? median(list.filter((v) => v !== null)) : null)
  return {
    group,
    runs: own.length,
    memory: LAGS.map((_, k) => middle(own.map((r) => r.memory[k]))),
    repeats: middle(own.map((r) => r.repeats))
  }
})
await writeFile(
  path.join(HERE, 'real.json'),
  json({
    about:
      'Position errors of real systems, measured by study/real.mjs from public files: the results published with rpg_trajectory_evaluation (Zhang and Scaramuzza, IROS 2018; University of Zurich, MIT License) on the EuRoC data set (Burri et al. 2016), and the test files of evo (Michael Grupp) with the KITTI (Geiger et al. 2012) and TUM RGB-D (Sturm et al. 2012) data sets. Runs of drones, cars and hands with cameras, not of a vacuum with a laser.',
    lags: LAGS,
    groups,
    runs
  })
)
