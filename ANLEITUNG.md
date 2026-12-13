# Anrufbuch – Einrichtung

Zeitaufwand: etwa 30 Minuten, nur einmal. Du brauchst nichts zu programmieren.

**Dateien zum Hochladen (genau diese vier):** `index.html`, `app.js`, `style.css`, `config.js`
Die alte Tracker-Datei bitte **nicht** hochladen.

---

## Schritt 1 – Webadresse über GitHub Pages

1. Bei github.com anmelden → oben rechts **+** → **New repository**.
2. Name: `anrufbuch`, Sichtbarkeit **Public** (kostenloses GitHub Pages geht nur so; es liegt nur Programmcode dort, keine Daten).
3. **Create repository** → Link **uploading an existing file** → die vier Dateien hineinziehen → **Commit changes**.
4. Im Repository: **Settings → Pages** → bei *Branch* `main` und `/ (root)` wählen → **Save**.
5. Nach 1–2 Minuten erscheint oben die Adresse, z. B. `https://DEINNAME.github.io/anrufbuch/`. Die Adresse notieren.

## Schritt 2 – Google-Anmeldung freischalten (Google Cloud Console)

1. https://console.cloud.google.com öffnen, mit deinem **privaten** Google-Konto anmelden.
2. Oben auf die Projektauswahl → **Neues Projekt** → Name `Anrufbuch` → Erstellen → Projekt auswählen.
3. Suche oben: **Google Drive API** → **Aktivieren**.
4. Suche oben: **Google Auth Platform** (früher „OAuth-Zustimmungsbildschirm“) → **Jetzt starten**:
   - App-Name: `Anrufbuch`, Support-E-Mail: deine Adresse
   - Zielgruppe: **Extern**
   - Kontaktadresse: deine Adresse → Zustimmen → Erstellen
5. Links **Zielgruppe** → *Testnutzer* → **Add users** → deine eigene Gmail-Adresse eintragen → Speichern.
6. Links **Datenzugriff** → **Bereiche hinzufügen** → im Filter `drive.appdata` suchen → Haken bei `.../auth/drive.appdata` → Aktualisieren → **Speichern**.
7. Links **Clients** → **Client erstellen**:
   - Anwendungstyp: **Webanwendung**, Name: `Tracker`
   - **Autorisierte JavaScript-Quellen** → URI hinzufügen: `https://DEINNAME.github.io` (ohne `/anrufbuch`, ohne Schrägstrich am Ende)
   - Erstellen → die **Client-ID** kopieren (endet auf `.apps.googleusercontent.com`).
8. Auf GitHub die Datei `config.js` öffnen → Stift-Symbol → zwischen die Anführungszeichen bei `CLIENT_ID: ""` die Client-ID einfügen → **Commit changes**.
   (Die Client-ID ist kein Geheimnis. Alternativ fragt die App beim ersten Start danach.)

**Hinweis zum Google-Warnhinweis:** Beim ersten Anmelden zeigt Google „Diese App wurde nicht von Google überprüft“. Das ist bei privaten Apps normal → **Weiter** wählen. Falls Google im Testmodus etwa jede Woche neu um Zustimmung bittet: unter **Zielgruppe → App veröffentlichen**. Die App wird dadurch nicht öffentlich auffindbar; nur wer die Adresse kennt und sich mit Google anmeldet, kommt an seine *eigenen* Daten.

## Schritt 3 – Erster Start (auf dem Mac)

1. Die GitHub-Adresse im Comet-Browser öffnen → **Mit Google anmelden** → Pop-up erlauben, falls gefragt.
2. **Passwort festlegen** (mind. 12 Zeichen). **Auf Papier notieren und sicher aufbewahren.** Ohne Passwort sind die Daten verloren, niemand kann sie wiederherstellen.
3. Gerätename: `Mac privat`, Haken **Dieses Gerät merken** setzen.

## Schritt 4 – Alte Daten übernehmen

Der alte Tracker bleibt unverändert und ist die Rückfallebene.

1. **Auf dem Mac:** alten Tracker öffnen → *Daten & Sicherheit* → **Verschlüsselte Sicherung erstellen** → Datei behalten.
2. Im Anrufbuch → *Daten & Sicherheit* → **Alte Sicherungen auswählen** → Datei wählen → altes Passwort eingeben → **Vorschau prüfen** → übernehmen.
3. **Auf dem Firmenrechner:** dasselbe mit der dortigen alten Sicherung (Anrufbuch öffnen, entsperren, **kein** Haken bei „Gerät merken“).
   Eine Dateiübertragung zwischen den Geräten ist nicht nötig: Doppelte Einträge werden anhand der ID erkannt.
4. Danach prüfen: *Alle Einträge* → **Alles** → Anzahl mit dem alten Tracker vergleichen.
5. Alte Termine erscheinen einmal in **Zu prüfen**, ihre Pauschalen als „nicht abgerechnet“. Bereits abgerechnete in **Provisionen** auswählen → *als abgerechnet markieren* (z. B. Rechnungsnummer „alt“).

## Schritt 5 – Testen, bevor du umsteigst

Ein paar Tage parallel zum alten Tracker arbeiten und prüfen:

- [ ] Eintrag auf dem Mac → erscheint nach spätestens 1 Minute (oder Klick auf *Jetzt aktualisieren*) am Firmenrechner
- [ ] Arbeitszeit auf einem Gerät starten, auf dem anderen pausieren/beenden
- [ ] WLAN kurz trennen → Eintrag machen → rote Warnung erscheint → WLAN an → grünes „Gespeichert“
- [ ] Termin mit Demo in der Vergangenheit → erscheint in *Zu prüfen*
- [ ] Zahlen in *Auswertung* mit dem alten Tracker vergleichen
- [ ] Sicherung herunterladen (*Daten & Sicherheit*)

## Täglicher Ablauf

- **Morgens:** Adresse öffnen → Mit Google anmelden → (nur Firmenrechner) Passwort.
- **Termin gebucht:** Taste `T` → CRM-Link und E-Mail einfügen (beides zusammen kopiert geht auch) → Demo-Datum → Speichern.
- **Einmal pro Woche:** Reiter **Zu prüfen** abarbeiten: *CRM öffnen* → Status klicken.
- **Monatsende:** Reiter **Provisionen** → alles auswählen → *CSV (Rechnungsanhang)* → Rechnung schreiben → *als abgerechnet markieren*. Bei Geldeingang → *als bezahlt markieren*.
- **Einmal im Monat:** *Verschlüsselte Sicherung herunterladen* und außerhalb von Google ablegen.

## Zweiter Auftraggeber (Abrechnung nach Stunden)

Oben rechts schaltest du zwischen zwei Auftraggebern um. Auftraggeber 2 hat eine **grüne Kopfzeile**, damit du nicht versehentlich beim falschen buchst.

**Einmalig einrichten** (*Daten & Sicherheit*, während Auftraggeber 2 gewählt ist):
1. Namen beider Auftraggeber eintragen.
2. Stundensatz, Prämie je stattgefundenem Termin und Umsatzsteuer prüfen.
3. Betriebsstätten, Gewerke und Quellen eintragen (eine pro Zeile).

Die Namen und Listen stehen nur verschlüsselt in deinem Google Drive, nicht im öffentlichen Code.

**Unterschiede zu Auftraggeber 1:**
- Eigene Tasten: A, Z, K, Q zählen als Gesamt; O, T, N, X, E, W werden getrennt gezählt.
- **Keine Kundendaten:** Termine haben nur Nummer, Datum, Betriebsstätte, Gewerk, Quelle und optional die SAP-Vorgangsnummer. Firma und Ansprechpartner bleiben in SAP.
- Arbeitszeit mit **Tätigkeit** (Telefonie, SAP-Dokumentation, …). Ein Wechsel der Tätigkeit beginnt einen neuen Zeitabschnitt. Es läuft immer nur eine Arbeitszeit: Startest du bei einem Auftraggeber, endet sie beim anderen.
- Reiter **Abrechnung:** Stunden × Stundensatz + Prämien, Umsatzsteuer, brutto. Das ist eine Grundlage für deine Rechnung, keine fertige Rechnung. Export als CSV und als Druckansicht (PDF).
- Reiter **Auswertung & Wochenbericht:** Wochenbericht als Text für die E-Mail oder als PDF.
- **Endgültig löschen:** *Daten & Sicherheit* → *Alle Daten endgültig löschen*. Das entfernt alle Dateien dieses Auftraggebers aus Google Drive, auf allen Geräten. Heruntergeladene Sicherungen musst du selbst löschen.

## Was wo gespeichert wird

- Google Drive, versteckter App-Ordner (in der normalen Drive-Ansicht unsichtbar): nur verschlüsselte Dateien. In der Google-Kontoübersicht erscheint die App unter dem Namen „Anrufbuch“.
- Browser: Gerätename, Geräte-ID, Google-E-Mail (für die Anmeldung); bei „Gerät merken“ zusätzlich der Schlüssel, der sich nicht auslesen lässt.
- **Achtung:** Unter Google-Konto → *Daten & Datenschutz → Apps mit Zugriff* gibt es „Ausgeblendete App-Daten löschen“. Das würde die Daten des Anrufbuchs löschen → deshalb die monatliche Sicherung.

## Wenn etwas nicht geht

| Meldung | Lösung |
|---|---|
| „Anmeldefenster wurde blockiert“ | In der Adressleiste Pop-ups für die Seite erlauben |
| „redirect_uri_mismatch“ / „origin“-Fehler | In Google Cloud bei den JavaScript-Quellen exakt `https://DEINNAME.github.io` eintragen |
| „access_denied“ | Deine Gmail-Adresse als Testnutzer eintragen (Schritt 2.5) |
| Roter Balken „nicht gespeichert“ | Internet prüfen, wird automatisch wiederholt. Seite nicht schließen, bis „✓ Gespeichert“ erscheint |
| „Google neu verbinden“ | Auf den roten Knopf klicken |
| „Bereits in einem anderen Tab geöffnet“ | Den anderen Tab benutzen oder schließen |
