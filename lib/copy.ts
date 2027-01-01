export type Lang = "de" | "en";
export const CONSENT = {
  de: "Bella&Bona darf mir per E-Mail Angebote zum Mittagessen im Büro schicken. Ich kann das jederzeit mit einer kurzen Antwort widerrufen.",
  en: "Bella&Bona may email me offers about office lunch. I can withdraw this at any time with a short reply.",
};
export const COPY = {
  de: {
    notice: "Demo für eine Fallstudie. Keine offizielle Seite von Bella&Bona.", other: "English", h1: "Wer zahlt was beim Mittagessen?",
    intro: "Ziehen Sie die Grenze: So viel übernimmt die Firma, den Rest zahlt das Team. Darunter sehen Sie, was das im Monat kostet.",
    firm: "Firma zahlt", staff: "Mitarbeitende zahlen", slider: "Anteil der Firma pro Essen",
    none: "Keine Lohnsteuer auf den Zuschuss.", flat: "Mitarbeitende zahlen weniger als 4,70 €. Für die Differenz fällt Pauschalsteuer an.", over: "Über 7,80 € ist der Zuschuss nicht mehr begünstigt. Diese Steuer ist hier nicht eingerechnet.", best: "Auf den steuerfreien Anteil setzen",
    headcount: "Mitarbeitende am Standort", days: "Tage mit Mittagessen pro Woche", uptake: "So viele essen mit", price: "Preis pro Essen",
    month: "im Monat für die Firma", meals: "Essen pro Monat", person: "pro Person, die mitisst", year: "im Jahr", tax: "davon Pauschalsteuer (25 %)", raise: "Gleicher Nettobetrag als Gehaltserhöhung, im Monat",
    fine: "Werte für 2027: Sachbezugswert 4,70 €, höchstens 7,80 € Zuschuss pro Arbeitstag. Gehaltsvergleich mit 45 % Abzügen und 21 % Arbeitgeberanteil gerechnet. Pauschalsteuer ohne Soli und Kirchensteuer. Eine Schätzung, keine Steuerberatung.",
    askH: "Die Berechnung als PDF für Ihre Chefin oder Ihren Chef", askP: "Eine Seite mit Ihren Zahlen, der Steuerregel und den Annahmen. Wir schicken sie an Ihre E-Mail-Adresse.",
    name: "Name", company: "Firma", email: "Geschäftliche E-Mail", postcode: "Postleitzahl", go: "PDF schicken", going: "Wird geschickt …", privacy: "Datenschutz", optional: "Freiwillig:",
    doneH: "Ihre Berechnung ist fertig", sent: "Wir haben sie an Ihre E-Mail-Adresse geschickt.", notSent: "Ihre Anfrage ist gespeichert. Der E-Mail-Versand ist in dieser Demo noch ausgeschaltet, laden Sie das PDF hier herunter.", confirm: "Für weitere E-Mails bestätigen Sie bitte noch den Link in der Nachricht.", download: "PDF herunterladen", error: "Das hat nicht geklappt. Prüfen Sie die Felder und versuchen Sie es noch einmal.",
  },
  en: {
    notice: "Demo for a case study. Not an official Bella&Bona page.", other: "Deutsch", h1: "Who pays what for lunch?",
    intro: "Drag the line: the company covers this much, your team pays the rest. Below you see what that costs each month.",
    firm: "Company pays", staff: "Employees pay", slider: "Company share per meal",
    none: "No wage tax on the subsidy.", flat: "Employees pay less than €4.70. The difference is subject to a flat tax.", over: "Above €7.80 the subsidy loses its tax advantage. That tax is not included here.", best: "Set to the tax-free share",
    headcount: "Employees at this location", days: "Lunch days per week", uptake: "How many join in", price: "Price per meal",
    month: "a month for the company", meals: "Meals per month", person: "per person who joins", year: "a year", tax: "of which flat tax (25%)", raise: "Same take-home amount as a pay rise, a month",
    fine: "2027 values: official meal value €4.70, subsidy of at most €7.80 per working day. The pay rise assumes 45% deductions and 21% employer costs. Flat tax excludes solidarity and church tax. An estimate, not tax advice.",
    askH: "The numbers as a PDF for your boss", askP: "One page with your numbers, the tax rule and the assumptions. We send it to your email address.",
    name: "Name", company: "Company", email: "Work email", postcode: "Postcode", go: "Send PDF", going: "Sending …", privacy: "Privacy", optional: "Optional:",
    doneH: "Your calculation is ready", sent: "We have sent it to your email address.", notSent: "Your request is saved. Email sending is still switched off in this demo, so download the PDF here.", confirm: "To receive further emails, please confirm the link in the message.", download: "Download PDF", error: "That did not work. Check the fields and try again.",
  },
} as const;
