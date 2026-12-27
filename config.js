// Edit this file, then reload the extension in brave://extensions.
export const CONFIG = {
  // Decks to finish. [] = every deck. To pick some: ["NOPAPER", "Parent::Child"]. Subdecks count too.
  decks: [],
  // Sites blocked at first. Once you change the list on the options page, that list is used instead.
  sites: ["x.com", "twitter.com", "reddit.com"],
  // true = new cards must also be finished. false = only learning and review cards.
  includeNew: true,
  // Study time needed per day, in minutes. 0 = only the cards matter.
  // Once you change it on the options page, that value is used instead.
  studyMinutes: 120,
  // true = time spent answering Anki cards counts toward studyMinutes.
  countAnkiTime: true,
  // Hour when a new day starts. Match "Next day starts at" in Anki.
  dayStartsAt: 4,
  ankiConnect: "http://127.0.0.1:8765",
  // Only needed if you set an apiKey in AnkiConnect.
  apiKey: "",
};
