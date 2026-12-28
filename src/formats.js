// The files for other tools, under the name this project has now. src/plan/ is sealed for the study and still says flatbot, its first name,
// in the line under a floor plan and in the first comment of a simulator's file.
import { FORMATS as SEALED } from './plan/export.js'

export const NAME = 'Will it vacuum?'
const NAMES = { json: { en: 'Plan (JSON)', pl: 'Plan (JSON)' } }
const renamed = (data) =>
  typeof data === 'string'
    ? data.replace(/(Made with|Drawn with|Narysowane w programie) flatbot\.?/g, `$1 ${NAME}`)
    : data

export const FORMATS = SEALED.map((format) => ({
  ...format,
  name: NAMES[format.id] ?? format.name,
  files: (...args) => format.files(...args).map((file) => ({ ...file, data: renamed(file.data) }))
}))
