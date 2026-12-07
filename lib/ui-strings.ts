// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {lessonImage:'A lesson being recorded at a desk',
 comingSoon:"Coming soon", creator:"Creator", batchTitle:"Export a batch",batchSample:"Load batch example (4 MB)",batchSampleCredit:"NASA Apollo 11 footage, public domain:",batchSampleLoading:"Loading the two example videos…",batchSampleFailed:"Could not load the example videos. Try loading them again.",batchPrice:"Export 2–20 videos on your device, one at a time.",batchCount:"Choose 2–20 videos for a batch.",checkBatch:"Checking your subscription…",batchFinished:"{completed} of {total} tracks exported.",batchPackaging:"Preparing ZIP…",batchDownloadZip:"Download ZIP",batchPrepareZip:"Prepare ZIP",batchArchiveFailed:"Could not prepare the ZIP. Retry or download tracks individually.",batchPartial:"{completed} of {total} tracks exported. Save the completed tracks from the list below. Export again to retry failed tracks.",batchNone:"No audio was exported. Check the messages beside each file and try again.",batchStopped:"Batch stopped: {completed} of {total} tracks exported. Save completed tracks individually or resume the batch.",batchProgress:"Batch export progress",stopped:"Extraction stopped.",batchUnreadable:"Could not export this track in the chosen format.",creatorNeeded:"This session has no verified batch subscription. Extract one video at a time for free.",batchAllowance:"Not enough batch files left this month.",batchRetry:"Could not confirm this batch. Your finished downloads are still here.",chooseMany:"Choose videos",comparePlans:"Compare plans",
 email:'Reply email',message:'Message',send:'Send message',sending:'Sending…',sent:'Your message has been saved for the owner.',sendError:'Your message was not saved. Please try again.', monthly:'Monthly',yearly:'Yearly',yearBill:'Billed $60 yearly. Save 16.7%.',monthBill:'Billed $6 monthly.',perMonth:'/month', singleBenefit:'Save one complete soundtrack.',batchBenefit:'Export a folder without restarting each lesson.',batchLimit:'Up to 20 videos per batch and 200 successful batch exports per month.',policyContact:'Contact the owner',contents:'On this page',freePrice:'$0',monthPrice:'$6',yearPrice:'$5',freeTier:'Free',paidTier:'Creator',lessonAlt:'A teacher recording a lesson at a desk',

  choose:'Choose a video', drop:'or drop your video here', first:'Choose a video first', extract:'Extract audio', replace:'Replace video', preview:'Preview extracted audio', playPreview:'Play preview', pausePreview:'Pause preview', previewPosition:'Preview position', previewFailed:'Preview could not play. You can still download the audio.', download:'Download audio', next:'Choose another video', format:'Output format', track:'Audio track', audioTracks:'audio tracks', compat:'One local video. M4A keeps compatible AAC only.', cancel:'Cancel extraction', reading:'Reading audio tracks…', encoding:'Saving audio', noTrack:'No audio track found. Choose a recording with sound.', invalid:'This recording could not be read. Try another copy.', aac:'Choose MP3 or WAV for this track.', failed:'Extraction could not finish. Try a smaller recording or a device with more memory.', skip:'Skip to content', signin:'Sign in',menu:'Menu',credit:'Built with ShipSite',questions:'Questions and answers', about:'About',support:'Contact support',
  // toolErrorTooLarge: "This file is over {limit}. Trim it or pick a smaller one.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
