# Bloomie

Privater Zyklus-Tracker als Web-App (PWA) fürs iPhone. Deutsch und Englisch. Kein Store, keine Werbung, keine Tracker.

## Was drin ist
- **Module:** jedes Feature hat einen eigenen Schalter (Blutungsstärke, Symptome, Schmerz, Stimmung, Schlaf, Sex, Gewicht, Medikamente, Notizen/Tags, eigene Tracker, Basaltemperatur, LH-Tests, Zervixschleim, Pille, Eisprung-Anzeige, Muster, Phasen-Erklärungen, Mondphase). Ausgeschaltete Module verschwinden überall, die Einträge bleiben.
- **Modus:** Einfach, Standard, Alles und Presets (Pille, Kinderwunsch, Symptome). Wechsel ohne Datenverlust.
- **Fragebogen** beim Start (alles überspringbar, später wiederholbar). Er erzeugt nur einen Vorschlag, den sie ändert und bestätigt.
- **Prognose als Zeitraum:** wahrscheinlichster Tag plus Fenster aus der Streuung der letzten Zyklen. Ungewöhnliche Zyklen werden markiert und nie heimlich verworfen. Messwerte (BBT, LH, Zervixschleim) haben Vorrang vor dem Kalender. Pillenmodus mit Packungstag und erwarteter Abbruchblutung.
- **Sync und Partner-Modus:** Einträge werden auf ihrem Handy verschlüsselt (AES-GCM). Der Partner sieht nur einen kleinen Schnappschuss, nur freigegebene Kategorien, nie Notizen.
- **Backup:** Datei (optional mit Passwort), Zwischenablage, CSV, Import. Arzt-Übersicht als PDF.
- **Datenschutz:** PIN-Sperre (Sichtsperre), Dark Mode, alle Daten löschen (lokal und in der Cloud).

## Dateien
| Datei | Aufgabe |
|---|---|
| `index.html`, `style.css` | Hülle und Aussehen |
| `js/model.js` | Module, Presets, Migration, Fragebogen-Vorschlag, Partner-Schnappschuss, CSV |
| `js/predict.js` | Prognose-Engine (rein, ohne Oberfläche) |
| `js/backup.js`, `js/report.js` | Passwort-Backup, PDF für die Frauenärztin |
| `js/core.js`, `js/views-*.js`, `js/app.js`, `js/i18n.js` | Zustand, Ansichten, Ereignisse, Texte |
| `sync.js` | verschlüsselter Sync und Partner-Verbindung |
| `config.js` | Supabase-URL und öffentlicher Schlüssel |
| `supabase/schema.sql` | Datenbank mit Zugriffsregeln |
| `sw.js`, `manifest.json`, `icon-*.png` | Installation und Offline-Start |
| `tests/`, `tools/build.js` | Tests und Versionsstempel |

## Einrichten (einmalig)
1. **Supabase-Projekt** auf supabase.com anlegen (kostenlos, Region Frankfurt).
2. **Authentication, Sign In / Providers:** "Allow anonymous sign-ins" einschalten.
3. **SQL Editor:** Inhalt von `supabase/schema.sql` einfügen und "Run" drücken.
4. **Project Settings, API Keys:** Project URL und den **Publishable key** in `config.js` eintragen. Niemals den Secret-/`service_role`-Key verwenden.
5. **GitHub Pages:** Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
6. **iPhone:** Adresse in Safari öffnen, Teilen, "Zum Home-Bildschirm", Bloomie **danach in der App** einrichten. Safari und die installierte App speichern getrennt.

## Änderungen veröffentlichen
```
node tools/build.js      # stempelt alle Skripte mit einer Versionsnummer
git add -A && git commit && git push
```
Der Stempel sorgt dafür, dass eine neue `index.html` nie auf alte Skripte trifft. Beim nächsten Öffnen erscheint in der App der Hinweis "Bloomie wurde aktualisiert".

## Tests
```
node --test tests/*.test.js          # Prognose, Module, Migration, Partner-Schnappschuss, CSV, Backup, PDF, Texte
node tests/e2e/flow.js               # ganze App im Browser (braucht playwright)
node tests/e2e/sync.js               # zwei Handys, Partner, neues Handy gegen einen Test-Server
node tests/e2e/migrate.js            # Stand der ersten Live-Version wird ohne Verlust übernommen
node tests/e2e/real.js               # dieselbe Geschichte gegen das echte Supabase (legt Testnutzer an, räumt Einträge auf)
```

## Datenschutz in einem Absatz
Alles, was sie einträgt, wird auf ihrem Handy verschlüsselt, bevor es die Cloud erreicht. Der Schlüssel entsteht aus dem Wiederherstellungs-Code, den nur sie hat. Wer das Supabase-Projekt betreibt, kann ihre Einträge nicht lesen. Der Partner bekommt nur einen kleinen Schnappschuss: Phase, nächste Periode und, wenn sie es einschaltet, Stimmung, Symptome, Schmerz, Schlaf, LH-Test, Pille von heute. Nie geteilt werden Notizen, Tags, Sex, Gewicht, Medikamente, Temperatur, Zervixschleim und eigene Tracker. Neues ist immer erst aus. Geht der Wiederherstellungs-Code verloren, sind die Cloud-Daten nicht mehr lesbar. Das Backup (Mehr, Backup & Import) ist die zweite Absicherung.

## Gut zu wissen
- **Supabase pausiert:** Kostenlose Projekte werden nach etwa einer Woche ohne Nutzung pausiert. Bei täglicher Nutzung passiert das nicht. Bloomie läuft lokal weiter, die Cloud lässt sich im Dashboard mit einem Klick wecken.
- **Schätzungen:** Bloomie ist keine Verhütungsmethode und kein Medizinprodukt.
- **Push-Erinnerungen** gibt es bewusst noch nicht. Sie bräuchten eine Supabase Edge Function mit Cron, iOS 16.4 oder neuer und die App auf dem Home-Bildschirm.
