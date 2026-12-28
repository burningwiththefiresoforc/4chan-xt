Please send pull requests if you think you can optimize or improve the function of this script. It's got like 15 years of legacy and a conversion from Coffeescript to Typescript. I'm going to make the primary focus of this script INCREMENTAL optimization and modernization. Conversion to TS was also never completed. Right now the source is a maze of circular dependencies and little documentation.

[LICENSE](https://github.com/burningwiththefiresoforc/4chan-xt/blob/project-XT/LICENSE)

[CHANGELOG](https://github.com/burningwiththefiresoforc/4chan-xt/blob/project-XT/CHANGELOG.md)

[INSTALL](https://github.com/burningwiththefiresoforc/4chan-xt/raw/refs/heads/project-XT/builds/4chan-XT.user.js)

[INSTALL (minified, recommended)](https://github.com/burningwiththefiresoforc/4chan-xt/raw/refs/heads/project-XT/builds/4chan-XT.min.user.js)

[BUG REPORT](https://github.com/burningwiththefiresoforc/4chan-xt/issues)

[4CHAN-XT FAQ](https://github.com/TuxedoTako/4chan-xt/wiki/Frequently-Asked-Questions)

[4CHAN-X FAQ](https://github.com/ccd0/4chan-x/wiki/Frequently-Asked-Questions)

[CONTRIBUTE](https://github.com/burningwiththefiresoforc/4chan-xt/blob/project-XT/CONTRIBUTING.md)

[Violentmonkey](https://github.com/violentmonkey/violentmonkey) or [Greasemonkey](https://github.com/greasemonkey/greasemonkey) are highly recommended over Tampermonkey as [Tampermonkey is closed source and collects a huge amount of telemetry](https://github.com/Tampermonkey/tampermonkey/issues/1515).

If you're looking for more styling options, I personally use [Stylechan](https://github.com/3nly/StyleChan), an actively maintained fork of [Oneechan](https://github.com/KevinParnell/OneeChan).

[This](https://pastebin.com/raw/AdvyhQ5G) is the captcha formatter that I prefer to use. I am not the original author, but I am responsible for all versions after [1.0](https://pastebin.com/kBrAWU7D) except 1.2.6. To prevent scope creep, I will not be adding it to this codebase, especially since scripts interacting with the captcha are liable to be obsoleted relatively quickly on 4chan.

Credit to

[no1d](https://github.com/no1d) -- [Soundpost on hover](https://github.com/TuxedoTako/4chan-xt/pull/204)

[Yurei TZK](https://github.com/yureitzk) -- [Image rotation controls](https://github.com/TuxedoTako/4chan-xt/pull/198)

[Audrey Drake](https://github.com/RalphORama) -- [Gallery image dimensions](https://github.com/ccd0/4chan-x/pull/3391) (Originally for 4chan-X)

[4chenz](https://github.com/4chenz) -- [Magnet link parsing](https://github.com/ccd0/4chan-x/pull/3303) (Originally for 4chan-X)

[Duane Moody](https://github.com/duanemoody) -- [Settings tabs](https://github.com/ccd0/4chan-x/pull/2867) (Originally for 4chan-X)

[Squawks](https://github.com/Squawks) -- [Highlighting Overrides Hiding Option](https://github.com/ccd0/4chan-x/pull/3284) (Originally for 4chan-X)

[ihavenoface](https://github.com/ihavenoface) -- [Inline Reporting](https://github.com/ihavenoface/4chan-x/commit/8d9129775adf36add6e397abb2569612a2894bec) (Originally for 4chan-X)

[Nick S. B.](https://github.com/nick-s-b) && [Kalle Leskinen](https://github.com/KalleLeskinen) -- I stole their [desuarchive fix](https://github.com/nick-s-b/4chan-xt/pull/6)

[figamin](https://github.com/figamin) && [RyanHx](https://github.com/RyanHx) -- I stole their [WEBM controls fix](https://github.com/figamin/Allchan-XT-Plus/pull/1)

[Kody](https://github.com/mkody) -- Owner of [tf.rita.moe](https://tf.rita.moe/)

4chan X/XT was previously developed by [TuxedoTako](https://github.com/TuxedoTako), [ccd0](https://github.com/ccd0/4chan-x), [aeosynth](https://github.com/aeosynth/4chan-x), [Mayhem](https://github.com/MayhemYDG/4chan-x), [ihavenoface](https://github.com/ihavenoface/4chan-x), [Zixaphir](https://github.com/zixaphir/appchan-x), [Seaweed](https://github.com/seaweedchan/4chan-x), and [Spittie](https://github.com/Spittie/4chan-x), with contributions from many others.

Thanks to all.

Other features and fixes:

- Icons for embed links are now SVG rather than PNG, making them styleable.

- Tripcodes are a separate element again

- Modernized loopvid and twitframe

- Linkification for magnets works a little better now

- Gallery download button

- Several other little bugfixes

### TODO

<details>

- [ ] Clean up circular dependencies
- [ ] Migrate altchan functionality (_maybe_)
    - Long term it would likely be better to maintain separate forks for different chans. This would probably require creating a script that can synchronize different forks/branches.
- [ ] Drop extension support
    - The extension is only chrome compatible and I'm not sure anybody even uses it or if it even works anymore.
- [ ] Options search bar

</details>

## Policy on LLM generated code

Like it or not LLM generated code is a reality in our day and age. There is already LLM generated code present in this project. But for quality and scope reasons, here are some expectations the current maintainer ([burningwiththefiresoforc](https://github.com/burningwiththefiresoforc)) would like to lay out for anybody contributing using these tools (and some that apply to all contributions).

- The opening comments for pull requests and interactions with the maintainer should be written by a human author. This shows some level of personal responsibility and care when contributing, and LLMs can sometimes be overly verbose.
- The codebase's existing helper functions and libraries should be used or at least retrofitted whenever possible. Other projects, while adding useful features, have blazed forward often without using or improving upon the already existing architecture. The current project was started with the explicit intention of avoiding this pitfall. No offense is intended toward these other projects, this is simply a difference in ideals.
- Multiple features should be broken up into multiple pull requests.
- Optimization should be a priority.
- Improving the codebase will always take precedence over adding features.
- Small, lightweight features will always take precedence over large or performance hogging features.

## What Should I Contribute?

This fork is intended to _maintain_ the 4chan-X/XT tradition rather than significantly push development forward. This means that the most valuable contributions will be future-proofing and those that improve the ease of maintenence, such as clearing out the junk that has accumulated over the years. I want to narrow scope wherever it is reasonable to.

Contributions should ideally be 4chan focused. As explained [here](https://github.com/TuxedoTako/4chan-xt/issues/177) altchan support is a bit of a lost cause. In the future, support for these other chans may be dropped entirely for the main branch and migrated to alternate branches or repos. This is a better model than a one-size-fits-all and would probably improve compatibility for everybody in the long run. Chans come and go and often contributions to 4chan-X/XT for compatibility are not maintained by their authors or very well documented.
- People looking to contribute to altchans should check out [figamin's Allchan-XT-Plus](https://github.com/figamin/Allchan-XT-Plus) or may be better off contributing directly to the frontend of their respective imageboard which often will have a public repo.
- A worthy endeavor would be a script that offers a way to synchronize the thread watcher and other 4chan-XT features between different imageboards, which would take the burden off of the main branch of 4chan-XT for this. This is the main obstacle for creating a more decentralized branch/fork model.

<details>
<summary>Old readme</summary>

4chan XT is a script that adds various features to anonymous imageboards. It was originally developed for 4chan but has
no affiliation with it.

4chan XT was originally forked from [4chan X](https://github.com/ccd0/4chan-x) for
[this PR](https://github.com/ccd0/4chan-x/pull/3341), It is a migration of 4chan X from coffeescript to
TypeScript/JavaScript. It is named XT both as a continuation of eXTended, and a T for TypeScript. The goals of this
project is to first get a working bundle from js/ts files, and then gradually convert js files to ts and add types as
needed.

New features since the fork include:

- Fetching the thread from an external archive and inserting deleted posts
- Basic audio posts support
- Automatically converting unsupported image files to png
- Automatically JPG'ing image files above the size limit
- Having both relative time and a timestamp on a post at the same time
- Counting poster ID's as a replacement of the deleted IP counter
- Hiding all posts from a poster ID in a thread
- A manifest v3 version for chromium browsers dropping support for v2
- A button to un-randomize a filename in the quick reply
- Showing the reason a post was filtered in the stub
- Marking replies to your post on the scroll bar

4chan X was previously developed by [ccd0](https://github.com/ccd0/4chan-x),
[aeosynth](https://github.com/aeosynth/4chan-x), [Mayhem](https://github.com/MayhemYDG/4chan-x),
[ihavenoface](https://github.com/ihavenoface/4chan-x), [Zixaphir](https://github.com/zixaphir/appchan-x),
[Seaweed](https://github.com/seaweedchan/4chan-x), and [Spittie](https://github.com/Spittie/4chan-x), with contributions
from many others.

## Please note
**Uninstalling**: 4chan XT disables the native extension, so if you uninstall 4chan XT, you'll need to re-enable it.
To do this, click the `[Settings]` link in the top right corner, uncheck "`Disable the native extension`" in the panel
that appears, and click the "`Save Settings`" button. If you don't see a "`Save Settings`" button, it may be being
hidden by your ad blocker.

**Private browsing**: By default, 4chan XT remembers your last read post in a thread and which posts were made by you,
even if you are in private browsing / incognito mode. If you want to turn this off, uncheck the
`Remember Last Read Post` and `Remember Your Posts` options in the settings panel. You can clear all 4chan browsing
history saved by 4chan XT by resetting your settings. This fork also includes an option to export settings without
exporting your history.

Use of the "Link Title" feature to fetch titles of Youtube links is subject to Youtube's
[Terms of Service](https://www.youtube.com/t/terms) and [Privacy Policy](http://www.google.com/policies/privacy).
For more details on what information is sent to Youtube and other sites, and how to turn it off if you don't want the
feature, see upstream 4chan X's [privacy documentation](https://github.com/ccd0/4chan-x/wiki/Privacy).

## Install

To run an user script, you need an user script manager like Violentmonkey
\([Chrome](https://chromewebstore.google.com/detail/violentmonkey/jinjaccalgkegednnccohejagnlnfdag),
[Firefox](https://addons.mozilla.org/firefox/addon/violentmonkey/),
[Edge](https://microsoftedge.microsoft.com/addons/detail/eeagobfjdenkkddmbclomhiblgggliao)), or tampermonkey
\([Chrome](https://chrome.google.com/webstore/detail/dhdgffkkebhmkfjojejmpbldmpobfkfo),
[Firefox](https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/),
[Edge](https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd),
[Safari](https://apps.apple.com/app/tampermonkey/id6738342400)).

This fork is distributed through [GitHub releases](https://github.com/TuxedoTako/4chan-xt/releases) and [Greasy Fork](https://greasyfork.org/scripts/489508-4chan-xt).
There are known issues with updating user scripts through GitHub: [#34](https://github.com/TuxedoTako/4chan-xt/issues/34)
[violentmonkey#1673](https://github.com/violentmonkey/violentmonkey/issues/1673), but Greasy Fork doesn't allow the
minified version. Automatic updates are supported for the user script version, but not the Chrome extension.

## Build from source

The simplest build is as easy as `npm install` `npm run build`, but there are some options:

- `-min`: Minified output.
- `-platform=userscript`, `-platform=crx`: Only builds for one platform, and removes code related to only the other.
  Note that without this, the code is only build once without this optimization for both.
- `-no-format` Skips some formatting like switching the indent from the TypeScript output back from 4 to 2, and removing
  the decaffeinate suggestions comments. Might speed up the build, but the result is larger.
- `-test` Include tests in build.

## Troubleshooting
If you encounter a bug, try the steps [here](https://github.com/TuxedoTako/4chan-xt/blob/project-XT/CONTRIBUTING.md#reporting-bugs),
then report it to the [issue tracker](https://github.com/TuxedoTako/4chan-xt/issues?q=is%3Aopen+sort%3Aupdated-desc).
If the bug seems to be caused by a script update, you can install a old version from the
[GitHub releases](https://github.com/TuxedoTako/4chan-xt/releases) or from
[Greasy Fork](https://greasyfork.org/scripts/489508-4chan-xt/versions).

## More information
- [Changelog](https://github.com/TuxedoTako/4chan-xt/blob/project-XT/CHANGELOG.md)
- [Frequently Asked Questions for this fork](https://github.com/TuxedoTako/4chan-xt/wiki/Frequently-Asked-Questions)
- [Frequently Asked Questions for upstream, most should still apply](https://github.com/ccd0/4chan-x/wiki/Frequently-Asked-Questions)
- [Report Bugs](https://github.com/TuxedoTako/4chan-xt/issues?q=is%3Aopen+sort%3Aupdated-desc)
- [Contributing](https://github.com/TuxedoTako/4chan-xt/blob/project-XT/CONTRIBUTING.md)

### TODO

<details>
<summary>Click to expand</summary>

- find alternative for `<% if (`
  - [x] made html templates jsx/txt functions
    - this uses the typescript compiler to compile the jsx
    - render code is in [src/globals/jsx.ts](./src/globals/jsx.ts)
  - [x] binary files are included as base64 in the bundle step, they do need explicit imports
  - [x] `<% if (readJSON('/.tests_enabled')) { %>`
    - replaced by `// #region tests_enabled` `// #endregion`
- build script
  - [x] userscript
  - [ ] .crx extension
    - [x] crx directory that can be loaded as an unpacked extension is created
- [x] port updates made to 4chan-X made since this was forked
- [ ] Clean up circular dependencies

</details>

### Other notes about this fork

<details>
<summary>Click to expand</summary>

- A lot of files have circular dependencies, but rollup can handle that
  - but for some scripts that add to the same object I had to merge them, like Posting/QR and site/SW.yotsuba.js
  - sometimes something might not be initialized before use, for example, `$.dict()` and `$.SECONDS`
    - I moved these to a new file called helpers.ts, which shouldn't have dependencies itself
- tsconfig.json has `"checkJs": true,`, and a lot of js files report type errors when opened because of unknown
  properties on objects and reassigning variables with different types. These errors don't block the bundle at this moment.
- the es 2020 target was chosen for optional chaining
- @violentmonkey/types was chosen over @types/greasemonkey because @types/greasemonkey only declares the GM object,
  and not GM\_ functions

</details>
</details>
