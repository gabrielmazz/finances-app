const { AndroidConfig, withAndroidManifest, withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

module.exports = function withAndroidStartup(config, { emulator }) {
	config = withAppBuildGradle(config, (config) => {
		// RN 0.88 pins 0.12.1, which can look for ARM libraries under x86_64.
		const dependency = 'implementation("com.facebook.soloader:soloader:0.13.0")';
		const gradle = config.modResults;
		if (gradle.language !== 'groovy' || !/^dependencies \{$/m.test(gradle.contents)) {
			throw new Error('Could not configure SoLoader in the generated Android project');
		}
		if (!gradle.contents.includes(dependency)) {
			gradle.contents = gradle.contents.replace(/^dependencies \{$/m, `dependencies {\n    ${dependency}`);
		}
		if (!gradle.contents.includes('bundleTask.jsBundleDir.get().dir("www.bundle")')) {
			gradle.contents += `
// Expo DOM uses hashed filenames. Retain only the assets of this bundle.
tasks.withType(com.facebook.react.tasks.BundleHermesCTask).configureEach { bundleTask ->
    bundleTask.doFirst {
        project.delete(bundleTask.jsBundleDir.get().dir("www.bundle"))
    }
}
`;
		}
		return config;
	});
	config = withAndroidManifest(config, (config) => {
		const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
		// The .emulador package talks to the local Firebase Emulator over HTTP.
		application.$['android:usesCleartextTraffic'] = emulator ? 'true' : 'false';
		return config;
	});
	return withGradleProperties(config, (config) => {
		// Expo Updates' Kotlin symbol processor can exhaust the template's 512 MiB Metaspace.
		const args = config.modResults.find(property => property.type === 'property' && property.key === 'org.gradle.jvmargs');
		if (args) args.value = args.value.replace('-XX:MaxMetaspaceSize=512m', '-XX:MaxMetaspaceSize=1024m');
		return config;
	});
};
