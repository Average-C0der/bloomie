# Bloomie

Privater Zyklus-Tracker als Web-App (PWA) für das iPhone. Deutsch und Englisch.

## Aufbau
- `index.html`: die ganze App
- `sync.js`: verschlüsselter Sync und Partner-Verbindung
- `config.js`: hier kommen Supabase-URL und Anon-Key rein (leer = nur lokal auf dem Handy)
- `supabase/schema.sql`: Datenbank mit Zugriffsregeln
- `vendor/supabase.js`: supabase-js 2.45.4, selbst gehostet
- `sw.js`, `manifest.json`, `icon-*.png`: damit Bloomie auf dem Home-Bildschirm läuft und offline startet

## Einrichten (einmalig)
1. **Supabase-Projekt** auf supabase.com anlegen (kostenlos, Region Frankfurt).
2. **Authentication, Sign In / Providers:** "Allow anonymous sign-ins" einschalten.
3. **SQL Editor:** Inhalt von `supabase/schema.sql` einfügen und "Run" drücken.
4. **Project Settings, API:** "Project URL" und den **anon public** Key kopieren und in `config.js` eintragen.
   Niemals den `service_role` Key verwenden oder weitergeben.
5. **GitHub Pages:** Repository, Settings, Pages, "Deploy from a branch", Branch `main`, Ordner `/ (root)`.
6. **iPhone:** Adresse in Safari öffnen, Teilen, "Zum Home-Bildschirm".

## Datenschutz
- Alles, was sie einträgt (Periode, Stimmung, Symptome, Notizen), wird auf ihrem Handy verschlüsselt, bevor es die Cloud erreicht (AES-GCM). Der Schlüssel entsteht aus dem Wiederherstellungs-Code, den nur sie hat.
- Der Partner sieht nur einen kleinen Schnappschuss: Phase, nächster Periodenstart, optional Stimmung und Symptome von heute. Notizen nie. Sie schaltet jede Kategorie einzeln frei und kann die Verbindung jederzeit trennen.
- Verlust des Wiederherstellungs-Codes bedeutet: Die Cloud-Daten sind nicht mehr lesbar. Das Backup (Wir, Backup) bleibt als zweite Absicherung.
