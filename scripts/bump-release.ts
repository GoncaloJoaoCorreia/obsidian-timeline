import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

export type Bump = 'major' | 'minor' | 'patch'

const UNRELEASED_HEADING = '## [Unreleased]'

export const unreleasedSection = (changelog: string): string => {
  const start = changelog.indexOf(UNRELEASED_HEADING)
  if (start === -1) throw new Error('CHANGELOG.md has no [Unreleased] section')
  const rest = changelog.slice(start)
  const next = rest.indexOf('\n## ', UNRELEASED_HEADING.length)
  return next === -1 ? rest : rest.slice(0, next)
}

export const detectBump = (changelog: string): Bump => {
  const section = unreleasedSection(changelog)
  if (/BREAKING[ -]CHANGES?/i.test(section)) return 'major'
  if (/^### Added$/m.test(section)) return 'minor'
  return 'patch'
}

export const nextVersion = (current: string, bump: Bump): string => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(current)
  if (!match) throw new Error(`invalid semver version: ${current}`)
  let major = Number(match[1])
  let minor = Number(match[2])
  let patch = Number(match[3])
  if (bump === 'major') {
    major += 1
    minor = 0
    patch = 0
  } else if (bump === 'minor') {
    minor += 1
    patch = 0
  } else {
    patch += 1
  }
  return `${major}.${minor}.${patch}`
}

export const applyBump = (changelog: string, version: string, date: string): string => {
  const start = changelog.indexOf(UNRELEASED_HEADING)
  if (start === -1) throw new Error('CHANGELOG.md has no [Unreleased] section')
  return changelog.slice(0, start) + UNRELEASED_HEADING + `\n\n## [${version}] - ${date}` + changelog.slice(start + UNRELEASED_HEADING.length)
}

const writeJson = (path: string, value: unknown): void => {
  fs.writeFileSync(path, JSON.stringify(value, null, 2) + '\n')
}

const main = (): void => {
  const changelog = fs.readFileSync('CHANGELOG.md', 'utf8')
  const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8')) as { version: string; minAppVersion: string }
  const versions = JSON.parse(fs.readFileSync('versions.json', 'utf8')) as Record<string, string>
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version: string }
  const from = manifest.version
  const bump = detectBump(changelog)
  const version = nextVersion(from, bump)
  const date = new Date().toISOString().slice(0, 10)
  const notes = unreleasedSection(changelog).slice(UNRELEASED_HEADING.length).trim() || 'No changelog entries for this release.'
  fs.writeFileSync('CHANGELOG.md', applyBump(changelog, version, date))
  manifest.version = version
  writeJson('manifest.json', manifest)
  versions[version] = manifest.minAppVersion
  writeJson('versions.json', versions)
  pkg.version = version
  writeJson('package.json', pkg)
  fs.writeFileSync(process.env.RELEASE_NOTES_FILE || 'release-notes.md', notes + '\n')
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\nbump=${bump}\n`)
  }
  console.log(`bump=${bump} version=${from} -> ${version}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
