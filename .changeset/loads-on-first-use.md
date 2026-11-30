---
'@otwdesign/plugin-storage': patch
---

The plugin's code loads when it's first used, not when the site starts. A site imports a
plugin's entry at start and its admin entry with the admin's routes, and both used to bring
everything along: the S3 client and its signing, the Vercel Blob driver, the connection test, the
copy and the admin's screens. Now each is imported the first time it's needed, so a site with
the plugin loads 20 KB of it at start, down from 86 KB, and one that serves its files from a
public address never loads the S3 client until someone uploads. Pages, uploads and the plugin's
screens are byte for byte what they were.

A driver's name is also looked up among the drivers the plugin built only: a name every object
has, such as `constructor`, set through `STORAGE_DRIVER`, is no longer taken for a driver.
