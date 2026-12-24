import { PREPARATION_MS } from "./preparation";
import {
  getPractice,
  practiceForPreset,
  type LibraryFilter,
  type PracticeId,
} from "./practices";
import { useAppNavigation } from "./useAppNavigation";
import { PracticeLibrary } from "./components/PracticeLibrary";
import { PracticeDetails } from "./components/PracticeDetails";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { appDefaults, chooseBackground, mediaUrl } from "./media";
import { validConfiguredRhythm } from "./duration-controls";
import { loadSettings, launchNavigation as updateNavigation, type Settings } from "./settings";
import { chooser, type SetupScreen } from "./navigation";
import { crossDocument, documentNavigation, isKidsScreen, kidsLibrary, withinDocument } from "./document-navigation";
import { kidsDocument } from "./document-section";
import {
  editRhythm,
  selectPreset,
  selectCustom,
  type PresetKey,
} from "./presets";
import { useLanguage } from "./i18n";
import { useBreathingSession } from "./useBreathingSession";
import { SessionExitDialog } from "./components/SessionExitDialog";
import { useOfflineSupport } from "./useOfflineSupport";
import { Brand } from "./components/Brand";
import { AdvancedOptions } from "./components/AdvancedOptions";
import { SettingsPanel } from "./components/SettingsPanel";
import { BeeIntroduction } from "./components/BeeIntroduction";
import { BeeSession } from "./components/BeeSession";
import { MagicBalloonIntroduction } from "./components/MagicBalloonIntroduction";
import { MagicBalloonSession } from "./components/MagicBalloonSession";
import { loadMagicBalloonSettings, magicBalloonSessionSettings, normalizeMagicBalloonSettings, saveMagicBalloonSettings } from "./magic-balloon-settings";
import { beeSessionSettings, loadBeeSettings, normalizeBeeSettings, saveBeeSettings } from "./bee-settings";
import type { KidsPracticeId } from "./kids-settings";
import { FlowerCandleIntroduction } from "./components/FlowerCandleIntroduction";
import { FlowerCandleSession } from "./components/FlowerCandleSession";
import { preloadFlowerCandleArt } from "./prototypes/FlowerCandleCircle";
import { kidsSessionSettings, loadKidsSettings, normalizeKidsSettings, saveKidsSettings } from "./kids-settings";
import { SessionPanel } from "./components/SessionPanel";
import { InstallInvitation } from "./components/InstallInvitation";
import { AnalyticsConsent } from "./components/AnalyticsConsent";
import { HelpDialog } from "./components/HelpDialog";
import { appDocumentContent, type AppDocumentId } from "./app-documents";
import { KidsWelcomeDialog } from "./components/KidsWelcomeDialog";
import { FirstPracticeDialog } from "./components/FirstPracticeDialog";
import { useFirstPracticeGate } from "./useFirstPracticeGate";
import { hasReadKidsWelcome, rememberKidsWelcome } from "./kids-welcome";
import { analytics, type AnalyticsView } from "./analytics";
import "./style.css";
import "./prototypes/flower-candle.css";
import "./bee.css";
import "./magic-balloon.css";
const FlowerCandlePrototype = import.meta.env.DEV
  ? React.lazy(() => import("./prototypes/FlowerCandlePrototype"))
  : () => null;
const settingsBackground = mediaUrl("media/backgrounds/3.webp")!;
const route = documentNavigation();
const initialScreen = route.initial;
const launchNavigation = updateNavigation && withinDocument(updateNavigation.current.view)
  ? { ...updateNavigation, entries: updateNavigation.entries.filter(entry => withinDocument(entry.view)) }
  : route.existing ? { current: route.existing, entries: [route.existing] } : undefined;
const legacyKids = route.redirect ?? (!kidsDocument && updateNavigation && isKidsScreen(updateNavigation.current.view)
  ? updateNavigation.current.view.name === "session" ? updateNavigation.current.view.returnTo : updateNavigation.current.view
  : undefined);
const prototype = import.meta.env.DEV && new URLSearchParams(location.search).get("prototype") === "flower-candle";

function App() {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [helpView, setHelpView] = useState<"help" | "consent" | AppDocumentId | null>(() =>
    !kidsDocument && location.hash === "#accessibility" ? "accessibility" : null);
  const [kidsWelcomeRead, setKidsWelcomeRead] = useState(hasReadKidsWelcome);
  const [narrationBusy,setNarrationBusy]=useState(false);
  const [adultSettings, setAdultSettings] = useState<Settings>(loadSettings);
  const launchView = launchNavigation?.current.view ?? initialScreen;
  const launchSetup = launchView?.name === "session" ? launchView.returnTo : launchView;
  const launchKids = launchSetup?.name === "details" && getPractice(launchSetup.id)?.audience === "kids" ? launchSetup.id as KidsPracticeId : undefined;
  const [kidsSelected, setKidsSelected] = useState<KidsPracticeId|undefined>(launchKids);
  const [kidsSettings, setKidsSettings] = useState(() => {
    if (!kidsDocument || launchKids === "flower-candle" && launchNavigation?.current.draft?.practiceId === "flower-candle")
      return normalizeKidsSettings(kidsDocument ? launchNavigation?.current.draft : undefined);
    return loadKidsSettings();
  });
  const [beeSettings, setBeeSettings] = useState(() => {
    if (!kidsDocument || launchKids === "bee-breathing" && launchNavigation?.current.draft?.practiceId === "bee-breathing")
      return normalizeBeeSettings(kidsDocument ? launchNavigation?.current.draft : undefined);
    return loadBeeSettings();
  });
  const [balloonSettings, setBalloonSettings] = useState(() => {
    if (!kidsDocument || launchKids === "magic-balloon" && launchNavigation?.current.draft?.practiceId === "magic-balloon")
      return normalizeMagicBalloonSettings(kidsDocument ? launchNavigation?.current.draft : undefined);
    return loadMagicBalloonSettings();
  });
  const settings = useMemo(() => kidsSelected==='flower-candle' ? kidsSessionSettings(adultSettings,kidsSettings)
    : kidsSelected==='bee-breathing'?beeSessionSettings(adultSettings,beeSettings)
      : kidsSelected === "magic-balloon" ? magicBalloonSessionSettings(adultSettings, balloonSettings) : adultSettings,
    [adultSettings,kidsSettings,beeSettings,balloonSettings,kidsSelected]);
  useEffect(() => { if (kidsDocument) saveKidsSettings(kidsSettings); }, [kidsSettings]);
  useEffect(() => { if (kidsDocument) saveBeeSettings(beeSettings); }, [beeSettings]);
  useEffect(() => { if (kidsDocument) saveMagicBalloonSettings(balloonSettings); }, [balloonSettings]);
  useEffect(() => { if (kidsSelected==='flower-candle') preloadFlowerCandleArt(); },[kidsSelected]);

  const [background, setBackground] = useState(settingsBackground);
  const [failedImage, setFailedImage] = useState("");
  const previousImage = useRef("");
  const { language, setLanguage, t } = useLanguage();
  const { documents, kidsAnalyticsNotice } = useMemo(() => appDocumentContent(language), [language]);
  const session = useBreathingSession(settings, language),
    active = session.status !== "idle";
  useEffect(() => {
    if (kidsDocument || active) return;
    const openAccessibility = () => {
      if (location.hash === "#accessibility") setHelpView("accessibility");
    };
    window.addEventListener("hashchange", openAccessibility);
    return () => window.removeEventListener("hashchange", openAccessibility);
  }, [active]);
  const navigation = useAppNavigation({ ...session, stop: () => session.stop(!!kidsSelected && session.status === "completed") }, settings, setAdultSettings,
    (view,draft) => {
      const kids = view.name === "details" && getPractice(view.id)?.audience === "kids" ? view.id as KidsPracticeId : undefined;
      setKidsSelected(kids);
      if (kids) {
        if (kids==='flower-candle' && draft?.practiceId === kids) setKidsSettings(normalizeKidsSettings(draft));
        if (kids==='bee-breathing' && draft?.practiceId===kids) setBeeSettings(normalizeBeeSettings(draft));
        if (kids === "magic-balloon" && draft?.practiceId === kids) setBalloonSettings(normalizeMagicBalloonSettings(draft));
        return true;
      }
      return false;
    }, launchNavigation, initialScreen);
  const category = navigation.screen.name === "library" ? navigation.screen.filter ?? "all" : "all";
  const showKidsWelcome = kidsDocument && !kidsWelcomeRead;
  const [pendingCategory, setPendingCategory] = useState<LibraryFilter>();
  useLayoutEffect(() => {
    if (!route.switchingLibraries || !CSS.supports("selector(:active-view-transition-type(library-switch))") ||
      !matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    // Keep the outgoing library visible until both destination images can paint.
    const images = document.querySelectorAll<HTMLImageElement>(".settings-scenery, .brand-mark");
    void Promise.allSettled(Array.from(images, image => image.decode())).then(() => {
      document.documentElement.dataset.libraryReady = "";
    });
  }, []);
  useEffect(() => {
    if (kidsSelected && session.status === "completed") navigation.endSession();
  },[kidsSelected,session.status,navigation.endSession]);
  const choosingPractice = navigation.screen.name === "home" && navigation.screen.mode !== "selected";
  const analyticsView: AnalyticsView = active
    ? session.status === "completed" ? "completed" : session.inPreparation ? "preparation" : "practice"
    : navigation.screen.name === "details" ? `details/${navigation.screen.id}`
      : navigation.screen.name === "library" ? "library" : "settings";
  useEffect(() => {
    if (!kidsDocument) analytics.open(analyticsView, language, import.meta.env.PROD);
  }, [analyticsView, language]);
  useEffect(() => {
    const refreshPreferences = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setPendingCategory(undefined);
      const { sound, volume, background } = loadSettings();
      setAdultSettings(previous => ({ ...previous, sound, volume, background }));
      if (kidsDocument) {
        setKidsWelcomeRead(hasReadKidsWelcome());
        setKidsSettings(loadKidsSettings());
        setBeeSettings(loadBeeSettings());
        setBalloonSettings(loadMagicBalloonSettings());
      }
    };
    window.addEventListener("pageshow", refreshPreferences);
    return () => window.removeEventListener("pageshow", refreshPreferences);
  }, []);
  const practiceBackground = kidsSelected ? settingsBackground : background;
  const valid =
    validConfiguredRhythm(settings.rhythm) &&
    Number.isFinite(settings.minutes) &&
    settings.minutes >= 1 &&
    settings.minutes <= 120;
  const canStart = valid && (!kidsSelected || kidsWelcomeRead) && !navigation.settling && !navigation.exitPending;
  const firstPractice = useFirstPracticeGate(navigation.screen, settings, canStart, launchPractice);
  const { offlineStatus, beginPractice } = useOfflineSupport(
    firstPractice.open || narrationBusy || session.status === "running" || session.status === "paused" || navigation.settling || navigation.exitPending,
    adultSettings,
    navigation.snapshotForUpdate,
  );
  useEffect(() => {
    if (validConfiguredRhythm(adultSettings.rhythm) && Number.isFinite(adultSettings.minutes) && adultSettings.minutes >= 1 && adultSettings.minutes <= 120)
      try { localStorage.setItem("still-settings",JSON.stringify(adultSettings)); } catch {}
  },[adultSettings]);
  function selectBackground(selection: string, starting = false) {
    const asset = chooseBackground(selection, previousImage.current);
    setBackground(asset?.url || "");
    if (asset && (starting || active)) previousImage.current = asset.id;
    setFailedImage("");
  }
  function patch(patch: Partial<Settings>, keepPractice = false) {
    if (patch.rhythm !== undefined || patch.minutes !== undefined)
      session.cancelPreparation();
    if (patch.sound !== undefined) void session.changeSound(patch.sound);
    if (patch.background !== undefined) selectBackground(patch.background);
    if (kidsSelected) {
      if (patch.rhythm !== undefined || patch.minutes !== undefined) {
        if(kidsSelected==='flower-candle')setKidsSettings(value => normalizeKidsSettings({...value,...patch}));
        else if (kidsSelected === "bee-breathing") setBeeSettings(value=>normalizeBeeSettings({...value,...patch}));
        else setBalloonSettings(value => normalizeMagicBalloonSettings({ ...value, ...patch }));
      }
      const {rhythm: _rhythm, minutes: _minutes, practiceId: _id, preset: _preset, customRhythm: _custom, homePracticeSelected: _selected, ...shared} = patch;
      if (Object.keys(shared).length) setAdultSettings(value=>({...value,...shared}));
      return;
    }
    setAdultSettings((value) => {
      const next =
        patch.rhythm !== undefined
          ? editRhythm({ ...value, ...patch }, patch.rhythm)
          : { ...value, ...patch };
      return patch.rhythm !== undefined && !keepPractice
        ? { ...next, practiceId: practiceForPreset(next.preset) }
        : next;
    });
  }
  function launchPractice() {
    if (!canStart) return;
    // Close the update/reload race before React commits the running screen.
    beginPractice();
    if (session.start()) {
      navigation.beginSession(settings);
      if (!kidsSelected) selectBackground(settings.background, true);
    }
  }
  function start() { firstPractice.request(); }
  function onPreset(key: PresetKey) {
    if (choosingPractice || settings.practiceId !== practiceForPreset(key))
      analytics.selectPractice(practiceForPreset(key), language);
    session.cancelPreparation();
    const next = { ...(adultSettings.practiceId === practiceForPreset(key) ? adultSettings : selectPreset(adultSettings, key)),
      homePracticeSelected: true, practiceId: practiceForPreset(key) };
    setKidsSelected(undefined);
    setAdultSettings(next);
    navigation.open({ name: "home", mode: "selected" }, next);
  }
  function onCustom() {
    if (choosingPractice || settings.practiceId !== "custom") analytics.selectPractice("custom", language);
    session.cancelPreparation();
    const next = { ...selectCustom(adultSettings), homePracticeSelected: true, practiceId: "custom" };
    setKidsSelected(undefined);
    setAdultSettings(next);
    navigation.open({ name: "home", mode: "selected" }, next);
  }
  function openPractice(id: PracticeId) {
    const practice = getPractice(id)!;
    const details = { name: "details", id } as const;
    if (!withinDocument(details)) {
      analytics.leaveDocument();
      crossDocument(details, false, 1);
      return;
    }
    session.cancelPreparation();
    if (practice.audience === "kids") {
      const profile = id === "bee-breathing" ? beeSessionSettings(adultSettings, beeSettings)
        : id === "magic-balloon" ? magicBalloonSessionSettings(adultSettings, balloonSettings)
          : kidsSessionSettings(adultSettings, kidsSettings);
      if (kidsWelcomeRead) navigation.open(details, profile);
      return;
    }
    analytics.selectPractice(id, language);
    const next = adultSettings.practiceId === id ? { ...adultSettings, homePracticeSelected: true } : {
      ...adultSettings, homePracticeSelected: true, practiceId: id, preset: practice.preset, rhythm: [...practice.rhythm] as Settings["rhythm"], minutes: 3,
    };
    setAdultSettings(next);
    navigation.open(details, next);
  }
  function changeLibraryFilter(filter: LibraryFilter) {
    if (pendingCategory !== undefined) return;
    const target: SetupScreen = filter === "all" ? { name: "library" } : { name: "library", filter };
    if (withinDocument(target)) {
      navigation.filterLibrary(filter);
    } else {
      // An unacknowledged entry keeps its source in browser history to allow
      // cancel. A normal category change replaces the current library entry.
      const replace = kidsDocument || hasReadKidsWelcome();
      const backSteps = navigation.atStart() ? route.backSteps : 1;
      // Commit the pressed button's feedback before the browser replaces this document.
      flushSync(() => setPendingCategory(filter));
      analytics.leaveDocument();
      crossDocument(target, replace, replace ? backSteps : backSteps + 1);
      return;
    }
  }
  function acceptKidsWelcome() {
    rememberKidsWelcome();
    setKidsWelcomeRead(true);
  }
  function closeKidsWelcome() {
    if (route.backSteps) navigation.back();
    else crossDocument(chooser, true, 0);
  }
  function back() {
    if (!navigation.atStart()) navigation.back();
    else if (route.backSteps) history.go(route.backSteps === 2 && navigation.screen.name === "library" ? -2 : -1);
    else if (kidsDocument && navigation.screen.name === "details") navigation.replace(kidsLibrary);
    else if (kidsDocument) crossDocument(chooser, true, 0);
    else navigation.replace(chooser);
  }
  function reset() {
    session.cancelPreparation();
    setAdultSettings({ ...appDefaults });
    session.setMuted(false);
    selectBackground(appDefaults.background);
  }
  const advanced = (
    <AdvancedOptions
      t={t}
      settings={settings}
      patch={patch}
      muted={session.muted}
      onMute={() => session.setMuted(!session.muted)}
      onPreview={() => void session.preview()}
      onReset={active ? undefined : reset}
      audioStatus={session.audioStatus}
      disablePreview={session.inPreparation}
      offlineStatus={offlineStatus}
    />
  );
  const KidsSession = kidsSelected === "magic-balloon" ? MagicBalloonSession
    : kidsSelected === "bee-breathing" ? BeeSession : FlowerCandleSession;
  function closeHelp() {
    if (location.hash === "#accessibility") history.replaceState(history.state, "", location.pathname + location.search);
    setHelpView(null);
  }
  return (
    <div
      className={`app-page ${active ? "session" : "settings-screen"} ${!active && navigation.screen.name !== "home" ? "discovery-screen" : ""} ${kidsSelected ? "kids-prototype" : ""}`}
      dir={language === "he" ? "rtl" : "ltr"}
      lang={language}
    >
      {active && practiceBackground && practiceBackground !== failedImage && (
        <img
          className="scenery"
          src={practiceBackground}
          alt=""
          decoding="async"
          onError={() => setFailedImage(practiceBackground)}
        />
      )}
      <div className="scene-overlay" />
      <AnalyticsConsent t={t} active={active || narrationBusy} onVisibility={setPrivacyOpen}
        kidsAnalyticsNotice={kidsAnalyticsNotice}
        onOpenPrivacy={() => setHelpView("consent")} />
      {helpView && <HelpDialog t={t} documents={documents}
        initialDocument={helpView === "consent" ? "privacy" : helpView === "help" ? undefined : helpView}
        fromConsent={helpView === "consent"} onClose={closeHelp} />}
      {showKidsWelcome && <KidsWelcomeDialog t={t} accept={acceptKidsWelcome} back={closeKidsWelcome} />}
      {firstPractice.open && <FirstPracticeDialog key={language} language={language} t={t}
        onClose={firstPractice.cancel} onConfirm={firstPractice.confirm} />}
      <InstallInvitation t={t} home={!active && navigation.screen.name === "home"} privacyOpen={privacyOpen} />
      {navigation.exitPending && <SessionExitDialog t={t} stay={navigation.stay} end={navigation.endSession} settling={navigation.settling} />}
      <div className="app-view">
        <p className="sr-only" data-offline-status={offlineStatus} aria-live="polite">
          {t(offlineStatus)}
        </p>
        <Brand
          t={t}
          language={language}
          onLanguage={active ? undefined : setLanguage}
        />
        {!active && (navigation.screen.name === "library" || showKidsWelcome) ? (
          <PracticeLibrary
            t={t}
            category={showKidsWelcome ? "kids" : category}
            pendingCategory={pendingCategory}
            onCategory={changeLibraryFilter}
            onSelect={openPractice}
            back={back}
          />
        ) : !active && navigation.screen.name === "details" && navigation.screen.id === "magic-balloon" ? (
          <MagicBalloonIntroduction t={t} language={language} settings={settings} patch={patch}
            back={back} start={start} requestStart={firstPractice.request} preparing={session.preparing}
            onNarrationBusy={value => { if (value) beginPractice(); setNarrationBusy(value); }}
            unlockAudio={() => { session.cancelPreparation(); void session.unlockAudio(); }} />
        ) : !active && navigation.screen.name === "details" && navigation.screen.id === "bee-breathing" ? (
          <BeeIntroduction t={t} language={language} settings={settings} patch={patch}
            back={back} start={start} requestStart={firstPractice.request} preparing={session.preparing}
            onNarrationBusy={value=>{if(value)beginPractice();setNarrationBusy(value);}}
            unlockAudio={()=>{session.cancelPreparation();void session.unlockAudio();}}/>
        ) : !active && navigation.screen.name === "details" && navigation.screen.id === "flower-candle" ? (
          <FlowerCandleIntroduction t={t} language={language} settings={settings} patch={patch}
            back={back} start={start} requestStart={firstPractice.request} preparing={session.preparing}
            onNarrationBusy={value=>{if(value)beginPractice();setNarrationBusy(value);}}
            unlockAudio={()=>{session.cancelPreparation();void session.unlockAudio();}} />
        ) : !active && navigation.screen.name === "details" ? (
          <PracticeDetails
            practice={getPractice(navigation.screen.id)!}
            t={t}
            language={language}
            settings={settings}
            patch={(p) => patch(p, true)}
            back={back}
            start={() => void start()}
            valid={valid}
            preparing={session.preparing}
          />
        ) : session.status === "idle" ? (
          <SettingsPanel
            t={t}
            language={language}
            settings={settings}
            choosing={choosingPractice}
            chooseAnother={navigation.chooseHome}
            onCustom={onCustom}
            onPreset={onPreset}
            patch={patch}
            advanced={advanced}
            valid={valid}
            preparing={session.preparing}
            explore={() => navigation.open({ name: "library" })}
            onHelp={() => setHelpView("help")}
            start={() => void start()}
          />
        ) : kidsSelected ? (
          <KidsSession t={t} language={language} session={session} restart={() => void start()}
            stop={navigation.endSession} muted={session.muted || settings.sound === "silent"}
            onMute={() => { if (settings.sound === "silent") { session.setMuted(false);patch({sound:appDefaults.sound}); }
              else session.setMuted(!session.muted); }} />
        ) : (
          <SessionPanel
            t={t}
            status={session.status}
            phase={session.phase}
            language={language}
            routes={
              getPractice(settings.practiceId)?.routes ?? {
                inhale: "nose",
                exhale: "nose",
              }
            }
            remaining={(session.end - session.elapsed) / 1000}
            preparing={session.preparing}
            preparationProgress={
              session.inPreparation
                ? session.preparationElapsed / PREPARATION_MS
                : undefined
            }
            restart={() => void start()}
            pause={session.pause}
            resume={() => void session.resume()}
            stop={navigation.endSession}
            muted={session.muted || settings.sound === "silent"}
            onMute={() => {
              if (settings.sound === "silent") {
                session.setMuted(false);
                patch({ sound: appDefaults.sound });
              } else session.setMuted(!session.muted);
            }}
            advanced={advanced}
          />
        )}
      </div>
    </div>
  );
}
if (legacyKids || (prototype && !kidsDocument)) {
  crossDocument(legacyKids ?? kidsLibrary, true, 0, prototype);
} else {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      {prototype && hasReadKidsWelcome()
        ? <React.Suspense fallback={null}><FlowerCandlePrototype /></React.Suspense>
        : <App />}
    </React.StrictMode>,
  );
}
