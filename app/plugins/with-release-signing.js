// Signs release builds with the upload key when all four Gradle properties exist
// (for example in ~/.gradle/gradle.properties); otherwise release builds keep the debug key.
// Idempotent: running prebuild again doesn't duplicate anything.
const { withAppBuildGradle } = require('expo/config-plugins')

const MARKER = '// spotted-release-signing'
const PROPS = [
  'SPOTTED_UPLOAD_STORE_FILE',
  'SPOTTED_UPLOAD_STORE_PASSWORD',
  'SPOTTED_UPLOAD_KEY_ALIAS',
  'SPOTTED_UPLOAD_KEY_PASSWORD',
]

const signingConfig = `
        release { ${MARKER}
            if (${PROPS.map((name) => `project.hasProperty('${name}')`).join(' && ')}) {
                storeFile file(SPOTTED_UPLOAD_STORE_FILE)
                storePassword SPOTTED_UPLOAD_STORE_PASSWORD
                keyAlias SPOTTED_UPLOAD_KEY_ALIAS
                keyPassword SPOTTED_UPLOAD_KEY_PASSWORD
            }
        }`

const useUploadKey = `signingConfig((${PROPS.map((name) => `project.hasProperty('${name}')`).join(' && ')}) ? signingConfigs.release : signingConfigs.debug) ${MARKER}`

function applySigning(gradle) {
  if (gradle.includes(MARKER)) return gradle

  // 1. Add signingConfigs.release next to the template's debug config.
  const signingBlock = /signingConfigs\s*\{\s*\n(\s*)debug\s*\{[\s\S]*?\n\1\}/
  if (!signingBlock.test(gradle))
    throw new Error('with-release-signing: signingConfigs.debug not found in app/build.gradle')
  gradle = gradle.replace(signingBlock, (match) => match + signingConfig)

  // 2. Point buildTypes.release at it (the template signs release with the debug key).
  const releaseType = /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/
  if (!releaseType.test(gradle))
    throw new Error('with-release-signing: buildTypes.release signingConfig not found in app/build.gradle')
  return gradle.replace(releaseType, (_, before) => before + useUploadKey)
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy')
      throw new Error('with-release-signing: expected a Groovy app/build.gradle')
    mod.modResults.contents = applySigning(mod.modResults.contents)
    return mod
  })
}

module.exports.applySigning = applySigning
