/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Frayz defaults. Included at the end of firefox.js, so everything here wins.

// --- Tracking and fingerprinting protection ---------------------------------
pref("browser.contentblocking.category", "strict");
pref("privacy.trackingprotection.enabled", true);
pref("privacy.trackingprotection.pbmode.enabled", true);
pref("privacy.trackingprotection.socialtracking.enabled", true);
pref("privacy.trackingprotection.emailtracking.enabled", true);
pref("privacy.trackingprotection.emailtracking.pbmode.enabled", true);
pref("privacy.trackingprotection.cryptomining.enabled", true);
pref("privacy.trackingprotection.fingerprinting.enabled", true);
pref("privacy.annotate_channels.strict_list.enabled", true);
pref("privacy.fingerprintingProtection", true);
pref("privacy.fingerprintingProtection.pbmode", true);
pref("privacy.query_stripping.enabled", true);
pref("privacy.query_stripping.enabled.pbmode", true);
pref("privacy.bounceTrackingProtection.mode", 1);
pref("privacy.globalprivacycontrol.enabled", true);
pref("privacy.globalprivacycontrol.pbmode.enabled", true);
pref("network.cookie.cookieBehavior", 5);
pref("network.cookie.cookieBehavior.pbmode", 5);
pref("network.http.referer.XOriginTrimmingPolicy", 2);
pref("cookiebanners.service.mode", 1);
pref("cookiebanners.service.mode.privateBrowsing", 1);
pref("cookiebanners.service.enableGlobalRules.subFrames", false);

// --- Connection security -----------------------------------------------------
pref("dom.security.https_only_mode", true);
pref("dom.security.https_only_mode_pbm", true);
pref("security.OCSP.require", false);
pref("security.ssl.require_safe_negotiation", true);
pref("security.tls.enable_0rtt_data", false);
pref("media.peerconnection.ice.default_address_only", true);
pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true);
pref("network.prefetch-next", false);
pref("network.dns.disablePrefetch", true);
pref("network.dns.disablePrefetchFromHTTPS", true);
pref("network.predictor.enabled", false);
pref("network.http.speculative-parallel-limit", 0);
pref("browser.urlbar.speculativeConnect.enabled", false);
pref("browser.places.speculativeConnect.enabled", false);

// --- No telemetry, studies, or ads -------------------------------------------
pref("datareporting.healthreport.uploadEnabled", false);
pref("datareporting.policy.dataSubmissionEnabled", false);
pref("datareporting.usage.uploadEnabled", false);
pref("toolkit.telemetry.enabled", false);
pref("toolkit.telemetry.unified", false);
pref("toolkit.telemetry.archive.enabled", false);
pref("toolkit.telemetry.server", "data:,");
pref("toolkit.telemetry.newProfilePing.enabled", false);
pref("toolkit.telemetry.updatePing.enabled", false);
pref("toolkit.telemetry.bhrPing.enabled", false);
pref("toolkit.telemetry.firstShutdownPing.enabled", false);
pref("toolkit.telemetry.shutdownPingSender.enabled", false);
pref("toolkit.telemetry.coverage.opt-out", true);
pref("toolkit.coverage.opt-out", true);
pref("toolkit.coverage.endpoint.base", "");
pref("telemetry.fog.init_on_shutdown", false);
pref("browser.ping-centre.telemetry", false);
pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
pref("browser.newtabpage.activity-stream.telemetry", false);
pref("app.shield.optoutstudies.enabled", false);
pref("app.normandy.enabled", false);
pref("app.normandy.api_url", "");
pref("breakpad.reportURL", "");
pref("browser.tabs.crashReporting.sendReport", false);
pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false);
pref("dom.private-attribution.submission.enabled", false);
pref("browser.discovery.enabled", false);
pref("extensions.getAddons.showPane", false);
pref("extensions.htmlaboutaddons.recommendations.enabled", false);
pref("browser.dataFeatureRecommendations.enabled", false);
pref("browser.newtabpage.activity-stream.showSponsored", false);
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
pref("browser.newtabpage.activity-stream.showSponsoredCheckboxes", false);
pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons", false);
pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features", false);
pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
pref("browser.urlbar.suggest.quicksuggest.all", false);
pref("browser.urlbar.quicksuggest.dataCollection.enabled", false);
pref("browser.urlbar.trending.featureGate", false);
pref("browser.promo.focus.enabled", false);
pref("browser.promo.pin.enabled", false);
pref("browser.vpn_promo.enabled", false);
pref("browser.preferences.moreFromMozilla", false);
pref("browser.aboutwelcome.enabled", false);
pref("browser.shell.checkDefaultBrowser", false);
pref("identity.fxaccounts.toolbar.enabled", false);
pref("identity.fxaccounts.enabled", false);

// --- No Mozilla product promotion or reporting --------------------------------
pref("browser.preferences.experimental.hidden", true);
pref("signon.firefoxRelay.feature", "disabled");
pref("ui.new-webcompat-reporter.enabled", false);
pref("extensions.webcompat-reporter.enabled", false);
pref("app.feedback.baseURL", "https://github.com/KingAR1000/Frayz/issues");
pref("browser.contentblocking.report.monitor.enabled", false);
pref("browser.contentblocking.report.lockwise.enabled", false);
pref("browser.contentblocking.report.vpn.enabled", false);
pref("browser.contentblocking.report.proxy.enabled", false);
pref("browser.contentblocking.report.show_mobile_app", false);
pref("browser.privatebrowsing.vpnpromourl", "");
pref("browser.privatebrowsing.forceMediaMemoryCache", true);

// --- No built-in AI services --------------------------------------------------
pref("browser.ml.enable", false);
pref("browser.ml.chat.enabled", false);
pref("browser.ml.chat.sidebar", false);
pref("browser.ml.chat.menu", false);
pref("browser.ml.chat.page", false);
pref("browser.ml.chat.shortcuts", false);
pref("browser.ml.linkPreview.enabled", false);
pref("browser.ai.control.default", "blocked");
pref("browser.tabs.groups.smart.enabled", false);
pref("browser.smartwindow.enabled", false);

// --- Memory and CPU -----------------------------------------------------------
pref("browser.tabs.unloadOnLowMemory", true);
pref("browser.low_commit_space_threshold_percent", 10);
pref("dom.ipc.processCount", 4);
pref("dom.ipc.processPrelaunch.fission.number", 1);
pref("browser.sessionstore.interval", 30000);
pref("browser.sessionhistory.max_total_viewers", 2);
pref("browser.sessionstore.restore_on_demand", true);
pref("browser.sessionstore.restore_tabs_lazily", true);
pref("image.mem.surfacecache.discard_factor", 2);
pref("media.memory_cache_max_size", 32768);

// --- Responsiveness -----------------------------------------------------------
pref("nglayout.initialpaint.delay", 0);
pref("nglayout.initialpaint.delay_in_oopif", 0);
pref("gfx.canvas.accelerated.cache-size", 512);
pref("gfx.content.skia-font-cache-size", 32);
pref("image.mem.decode_bytes_at_a_time", 65536);
pref("network.dnsCacheEntries", 2000);
pref("network.dnsCacheExpiration", 3600);
pref("network.ssl_tokens_cache_capacity", 10240);
pref("network.http.max-persistent-connections-per-server", 10);
pref("network.http.pacing.requests.enabled", false);
pref("browser.cache.disk.metadata_memory_limit", 16384);
pref("browser.cache.jsbc_compression_level", 3);
pref("accessibility.force_disabled", 0);
pref("frayz.tabsleep.enabled", true);
pref("frayz.tabsleep.minutes", 20);
pref("frayz.sidebar.compact", false);
pref("frayz.sidebar.rounded", false);
pref("frayz.sidebar.quiet", false);
pref("frayz.home.art", "contour");
pref("frayz.home.clock", true);
pref("frayz.home.stats", true);

// --- Interface ----------------------------------------------------------------
pref("sidebar.revamp", true);
pref("sidebar.verticalTabs", true);
pref("sidebar.visibility", "always-show");
pref("sidebar.main.tools", "");
pref("sidebar.animation.duration-ms", 180);
pref("browser.tabs.inTitlebar", 1);
pref("browser.tabs.hoverPreview.enabled", true);
pref("browser.tabs.fadeOutUnloadedTabs", true);
pref("browser.toolbars.bookmarks.visibility", "never");
pref("browser.uidensity", 0);
pref("browser.compactmode.show", true);
pref("browser.download.autohideButton", true);
pref("browser.urlbar.trimHttps", true);
pref("browser.urlbar.trimURLs", true);
pref("general.smoothScroll", true);
pref("general.smoothScroll.msdPhysics.enabled", true);
pref("apz.overscroll.enabled", true);
pref("layout.css.prefers-color-scheme.content-override", 2);
pref("browser.theme.dark-private-windows", true);
pref("extensions.activeThemeID", "firefox-compact-dark@mozilla.org");
pref("widget.gtk.rounded-bottom-corners.enabled", true);
pref("browser.newtabpage.activity-stream.feeds.topsites", true);
pref("browser.newtabpage.activity-stream.showWeather", false);
pref("browser.newtabpage.activity-stream.system.showWeather", false);
pref("browser.preonboarding.enabled", false);
pref("termsofuse.bypassNotification", true);
pref("sidebar.verticalTabs.dragToPinPromo.dismissed", true);

// --- Frayz Shields: native ad and tracker blocking -----------------------------
pref("privacy.trackingprotection.content.protection.enabled", true);
pref("privacy.trackingprotection.content.protection.engines", "test_block");
pref("privacy.trackingprotection.content.protection.engines.pbmode", "test_block");
pref("privacy.trackingprotection.content.protection.test_list_urls", "chrome://browser/content/frayz/shields/easylist.txt|chrome://browser/content/frayz/shields/easyprivacy.txt|chrome://browser/content/frayz/shields/peterlowe.txt");
pref("frayz.shields.autoupdate", true);
pref("frayz.shields.lastUpdate", 0);
pref("frayz.shields.updateIntervalDays", 4);

// Settings: no Firefox-only panes or promos; help goes through frayz.lol.
pref("browser.preferences.aiControls", false);
pref("browser.settings-redesign.promo.dismissed", true);
pref("app.support.baseURL", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/");
pref("identity.sendtabpromo.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/send-tab");
pref("identity.sendtab.deviceissues.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/send-tab#w_i-dont-see-my-device-listed");
pref("browser.contentblocking.report.lockwise.how_it_works.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/password-manager-report");
pref("browser.contentblocking.report.social.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/social-media-tracking-report");
pref("browser.contentblocking.report.cookie.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/cross-site-tracking-report");
pref("browser.contentblocking.report.tracker.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/tracking-content-report");
pref("browser.contentblocking.report.fingerprinter.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/fingerprinters-report");
pref("browser.contentblocking.report.cryptominer.url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/cryptominers-report");
pref("app.normandy.shieldLearnMoreUrl", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/shield");
pref("signon.firefoxRelay.learn_more_url", "https://frayz.lol/help/%VERSION%/%OS%/%LOCALE%/firefox-relay-integration");
pref("toolkit.datacollection.infoURL", "https://frayz.lol/#faq");
pref("browser.lna.warning.infoURL", "https://frayz.lol/help/kb/control-personal-device-local-network-permissions-firefox");
pref("frayz.shields.cosmetic", true);

// --- Fewer background connections to Google and Mozilla -----------------------
pref("browser.search.suggest.enabled", false);
pref("browser.urlbar.suggest.searches", false);
pref("browser.urlbar.merino.endpointURL", "");
pref("browser.region.update.enabled", false);
pref("browser.region.network.url", "");
pref("network.connectivity-service.enabled", false);
pref("network.captive-portal-service.enabled", false);
pref("captivedetect.canonicalURL", "");
pref("geo.provider.network.url", "https://api.beacondb.net/v1/geolocate");
pref("browser.safebrowsing.downloads.remote.enabled", false);
pref("extensions.getAddons.cache.enabled", false);
pref("extensions.systemAddon.update.enabled", false);
pref("extensions.systemAddon.update.url", "");
pref("browser.uitour.enabled", false);
pref("browser.topsites.contile.enabled", false);
pref("browser.newtabpage.activity-stream.unifiedAds.tiles.enabled", false);
pref("browser.newtabpage.activity-stream.unifiedAds.spocs.enabled", false);
pref("browser.newtabpage.activity-stream.feeds.discoverystreamfeed", false);
pref("browser.newtabpage.activity-stream.discoverystream.enabled", false);
pref("browser.newtabpage.activity-stream.newtabWallpapers.enabled", false);
pref("browser.newtabpage.activity-stream.newtabWallpapers.v2.enabled", false);
pref("nimbus.rollouts.enabled", false);
pref("datareporting.policy.firstRunURL", "");

pref("frayz.tabarchive.days", 0);
pref("frayz.workspaces", "[]");
pref("frayz.shields.customLists", "[]");
