# Changelog

<!--
   You should *NOT* be adding new change log entries to this file.
   You should create a file in the news directory instead.
   For helpful instructions, please see:
   https://github.com/plone/plone.releaser/blob/master/ADD-A-NEWS-ITEM.rst
-->

<!-- towncrier release notes start -->

## 1.0.0a48 (2026-12-18)

No significant changes.


## 1.0.0a47 (2026-12-10)

No significant changes.


## 1.0.0a46 (2026-12-10)

No significant changes.


## 1.0.0a45 (2026-12-09)

No significant changes.


## 1.0.0a44 (2026-12-07)

No significant changes.


## 1.0.0a43 (2026-11-18)


### Internal:

- Re-releasing, since some deps were not updated. @sneridagh 

## 1.0.0a42 (2026-11-18)

No significant changes.


## 1.0.0a41 (2026-11-18)


### New features:

- Accept the new Plate region shape `blocks.main` with `"@type": "plate"` next to the legacy `blocks.__somersault__`, and add an upgrade step and a `bin/instance run` script that migrate `__somersault__` to `main` without changing the modification date, see plone/aurora#379. @sneridagh 


### Internal:

- Test against Plone 6.2.3, the version kitconcept.core uses. @sneridagh 

## 1.0.0a40 (2026-11-04)

No significant changes.


## 1.0.0a39 (2026-10-30)


### New features:

- Add email notifications for @mentions on wiki pages @iRohitSingh 

## 1.0.0a38 (2026-10-22)


### New features:

- Add the ``@inline-comments`` REST service for creating, replying to, editing,
  deleting, resolving, and reopening Plate comments outside the edit form, with
  lock enforcement and rich mention support. 

## 1.0.0a37 (2026-10-13)


### Bug fixes:

- Fix checks for whether the current user can delete a comment. @davisagli 

## 1.0.0a36 (2026-10-08)

No significant changes.


## 1.0.0a35 (2026-10-08)


### New features:

- Resolving an inline comment thread archives it instead of removing it: the server records who resolved it and when, and clears that again when the thread is reopened. @iFlameing 


### Bug fixes:

- Allow anonymous users to retrieve user info for mentions. @davisagli 

## 1.0.0a34 (2026-10-06)

No significant changes.


## 1.0.0a33 (2026-10-05)

No significant changes.


## 1.0.0a32 (2026-10-05)

No significant changes.


## 1.0.0a31 (2026-10-05)

No significant changes.


## 1.0.0a30 (2026-10-01)

No significant changes.


## 1.0.0a29 (2026-09-30)


### Internal:

- Update Plone 6.2.2 @sneridagh 

## 1.0.0a28 (2026-09-16)

No significant changes.


## 1.0.0a27 (2026-09-11)

No significant changes.


## 1.0.0a26 (2026-09-11)

No significant changes.


## 1.0.0a25 (2026-09-09)

No significant changes.


## 1.0.0a24 (2026-08-27)

No significant changes.


## 1.0.0a23 (2026-08-18)


### Documentation:

- Rewrote the package README and summary for publication on PyPI, replacing the generated placeholders with the actual feature set. @ericof 

## 1.0.0a22 (2026-07-28)

No significant changes.


## 1.0.0a21 (2026-07-22)


### New features:

- Add a permission-scoped @mentions user search endpoint and email notifications for new Plate mentions. [#mentions](https://github.com/kitconcept/volto-plate/issues/mentions)


### Internal:

- Refactored mention extraction and notification into a named `IMentions` utility, backed by shared `types` and mail-settings helpers. @ericof 


### Tests

- Reorganized the backend test suite to mirror the package layout and added functional mail-delivery coverage through `collective.MockMailHost`. @ericof 

## 1.0.0a20 (2026-07-17)

No significant changes.


## 1.0.0a19 (2026-07-08)

No significant changes.


## 1.0.0a18 (2026-07-06)

No significant changes.


## 1.0.0a17 (2026-07-06)


### Bug fixes:

- We used to restrict the types for the navigation. Now it's not needed. @sneridagh 

## 1.0.0a16 (2026-07-06)

No significant changes.


## 1.0.0a15 (2026-07-03)

No significant changes.


## 1.0.0a14 (2026-07-02)

No significant changes.


## 1.0.0a13 (2026-07-02)


### Internal:

- Updated the boilerplate to use the latest `monorepo_addon` template. @ericof [#440](https://github.com/kitconcept/volto-plate/issues/440)


### Tests

- Moved `test_upgrades.py` to `tests/setup` and switched `tests/test_comments` to use `http_request`. @ericof 

## 1.0.0a12 (2026-07-02)


### Internal:

- Use Python 3.14 and Plone 6.2.1 @sneridagh [#41](https://github.com/kitconcept/volto-plate/issues/41)

## 1.0.0a11 (2026-07-01)


### Internal:

- Downgrade the backend to use Python 3.12. @sneridagh [#40](https://github.com/kitconcept/volto-plate/issues/40)

## 1.0.0a10 (2026-07-01)


### Internal:

- Update to Plone 6.2.0 @sneridagh 
- Update translation. @iFlameing 

## 1.0.0a9 (2026-05-28)


### Bug fixes:

- Adds Workspace to navigation displayed types. @iFlameing

## 1.0.0a8 (2026-05-14)

No significant changes.


## 1.0.0a7 (2026-05-13)


### New features:

- Add workspace marker behavior to the Workspace content type to discover the nearest Workspace ancestor. @iFlameing

## 1.0.0a6 (2026-05-11)

No significant changes.


## 1.0.0a5 (2026-05-08)


### New features:

- Rename Wiki -> Workspace. @sneridagh [#18](https://github.com/kitconcept/volto-plate/issues/18)
- Add a folderish `Wiki` content type, constrain `WikiPage` placement, and move the example wiki page under `/wiki`. @sneridagh
- Add backend support for storing Plate block comments. @davisagli
- Added preview_image_link and other missing behaviors to WikiPage. @sneridagh
- Improve and complete demo content. @sneridagh


### Internal:

- Update example content. @ericof [#example](https://github.com/kitconcept/volto-plate/issues/example)
- Create a demo image with example content. @ericof
- Update to Plone 6.2.0rc1 and plone.restapi 10.0.0rc3. @davisagli
