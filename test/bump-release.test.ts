import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyBump, detectBump, nextVersion, unreleasedSection } from '../scripts/bump-release.ts'

const changelog = (unreleased: string) =>
  `# Changelog\n\n## [Unreleased]\n\n${unreleased}\n## [0.1.0] - 2026-12-15\n\n### Added\n\n- old entry\n`

test('detectBump: BREAKING CHANGE in Unreleased means major', () => {
  assert.equal(detectBump(changelog('### Fixed\n\n- a\n\nBREAKING CHANGE: b\n')), 'major')
})

test('detectBump: Added in Unreleased means minor', () => {
  assert.equal(detectBump(changelog('### Added\n\n- a\n')), 'minor')
})

test('detectBump: Fixed-only or empty Unreleased means patch', () => {
  assert.equal(detectBump(changelog('### Fixed\n\n- a\n')), 'patch')
  assert.equal(detectBump(changelog('')), 'patch')
})

test('detectBump: ignores categories outside Unreleased', () => {
  assert.equal(detectBump(changelog('### Fixed\n\n- a\n')), 'patch')
})

test('nextVersion bumps semver and rejects invalid versions', () => {
  assert.equal(nextVersion('0.1.0', 'patch'), '0.1.1')
  assert.equal(nextVersion('0.1.0', 'minor'), '0.2.0')
  assert.equal(nextVersion('0.1.0', 'major'), '1.0.0')
  assert.equal(nextVersion('1.2.3', 'minor'), '1.3.0')
  assert.throws(() => nextVersion('0.1', 'patch'))
})

test('applyBump moves Unreleased entries under the new version heading', () => {
  const out = applyBump(changelog('### Fixed\n\n- a\n- b\n'), '0.1.1', '2026-12-16')
  assert.ok(out.includes('## [Unreleased]\n\n## [0.1.1] - 2026-12-16\n\n### Fixed\n\n- a\n- b\n\n## [0.1.0] - 2026-12-15'))
})

test('unreleasedSection stops at the next version heading', () => {
  const section = unreleasedSection(changelog('### Fixed\n\n- a\n'))
  assert.ok(section.includes('- a'))
  assert.ok(!section.includes('0.1.0'))
})
