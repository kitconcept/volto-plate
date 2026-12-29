from plone import api

import pytest


class TestVersioning:
    """The types with the versioning behavior keep a version of every edit."""

    @pytest.mark.parametrize("portal_type", ["WikiPage", "Workspace"])
    def test_versionable(self, portal, portal_type):
        repository = api.portal.get_tool("portal_repository")
        assert portal_type in repository.getVersionableContentTypes()

    @pytest.mark.parametrize("portal_type", ["WikiPage", "Workspace"])
    def test_policies(self, portal, portal_type):
        repository = api.portal.get_tool("portal_repository")
        assert repository.getPolicyMap()[portal_type] == [
            "at_edit_autoversion",
            "version_on_revert",
        ]

    def test_upgrade_step(self, portal):
        setup_tool = api.portal.get_tool("portal_setup")
        repository = api.portal.get_tool("portal_repository")
        profile = "kitconcept.plate:default"
        repository.setVersionableContentTypes([
            portal_type
            for portal_type in repository.getVersionableContentTypes()
            if portal_type != "WikiPage"
        ])
        repository.removePolicyFromContentType("WikiPage", "at_edit_autoversion")
        repository.removePolicyFromContentType("WikiPage", "version_on_revert")
        assert "WikiPage" not in repository.getVersionableContentTypes()
        setup_tool.setLastVersionForProfile(profile, "20261112001")
        setup_tool.upgradeProfile(profile)
        assert setup_tool.getLastVersionForProfile(profile) == ("20261222001",)
        assert "WikiPage" in repository.getVersionableContentTypes()
        assert repository.getPolicyMap()["WikiPage"] == [
            "at_edit_autoversion",
            "version_on_revert",
        ]
