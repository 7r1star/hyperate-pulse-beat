# Puls-Beat

Ein eigenständiges Audio-Addon für [HypeRate Desktop](https://www.hyperate.io).

Ab deiner eingestellten Pulsgrenze hörst du einen dumpfen Herzschlag im Tempo des aktuell gemeldeten BPM-Werts. Zwischen Startgrenze und oberer Grenze steigt die Lautstärke sanft. Unter der Startgrenze blendet der Ton aus.

**Neu in Version 1.0.2:** Mit **Gesamtlautstärke (%)** kannst du den gesamten Ton leiser oder lauter stellen, auch im Testmodus. 100 % entspricht dem bisherigen Pegel; deine bisherigen Einstellungen bleiben erhalten.

## Unter Windows installieren

1. `pulse-beat.zip` **entpacken**.
2. Mit **Windows + R** diesen Ordner öffnen:
   `%APPDATA%\HypeRate Desktop Beta\addons`
3. Den entpackten Ordner **pulse-beat** dort hineinkopieren. `addon.json` und `main.js` müssen direkt in `addons\pulse-beat` liegen, nicht in einem weiteren Unterordner.
4. In [HypeRate Desktop](https://www.hyperate.io) unter **Integrations → Puls-Beat** einschalten und die Berechtigungen bestätigen.
5. **Test** einschalten. Ein gleichmäßiger Herzschlag sollte hörbar sein. Anschließend wieder ausschalten; mit dem nächsten Pulswert übernimmt dein gemessener Puls.

Es sind keine zusätzliche Software, keine Pakete und kein Build-Schritt nötig. Das Addon hat eine eigene ID und wird als eigene Kachel angezeigt. Es verwendet kein Overlay.

**Vorhandenes Addon aktualisieren:** Das Addon ausschalten, die ZIP entpacken und alle Dateien aus dem enthaltenen Ordner `pulse-beat` in deinen bestehenden Ordner `addons\pulse-beat` kopieren und ersetzen. Danach unter **Integrations → Puls-Beat** wieder einschalten und die geänderten Dateien bestätigen. Es kommen keine neuen Berechtigungen hinzu. Zum Veröffentlichen des Updates anschließend **Send a new version** verwenden.

## Einstellungen

| Einstellung | Standard | Bedeutung |
| --- | --- | --- |
| Gesamtlautstärke | 100 % | Gesamtpegel von 0 bis 200 %. 0 = stumm, 50 = leiser, 100 = bisheriger Pegel, 200 = lauter. Wirkt auf Live-Puls und Test. |
| Ton ab (BPM) | 100 | Ab einschließlich dieser Grenze beginnt der Ton. Du kannst zum Beispiel 120 einstellen. |
| Maximale Lautstärke ab (BPM) | 140 | Ab diesem Wert erreicht der Ton die eingestellte maximale Lautstärke. Liegt der Wert auf oder unter der Startgrenze, wird ab der Startgrenze die maximale Lautstärke verwendet. |
| Lautstärke an der Startgrenze | 8 % | Anfangslautstärke; wird auf das eingestellte Maximum begrenzt. |
| Maximale Lautstärke | 35 % | Oberer Lautstärkewert vor Anpassung durch die Gesamtlautstärke. Die tatsächliche Hörlautstärke hängt zusätzlich von Windows, Kopfhörern und Lautsprechern ab. |
| Lautstärke-Übergang | 2 Sekunden | Ungefähre Zeit für weiche Lautstärkeänderungen. Beim Unterschreiten der Grenze wird zügig ausgeblendet. |
| Stummschalten | Aus | Schaltet auch den Test stumm. |
| Test | Aus | Spielt ohne Sensor mit 120 BPM. Liegt deine Startgrenze höher, werden stattdessen Startgrenze + 10 BPM verwendet. |

Für eine **gleichbleibende Lautstärke oberhalb der Grenze** stellst du Anfangs- und Maximallautstärke auf denselben Prozentwert.

**Zu laut oder zu leise?** Schalte **Test** ein und ändere **Gesamtlautstärke (%)**, zum Beispiel auf 50 oder 150. Die Änderung wirkt sofort mit dem eingestellten weichen Übergang, ohne den Schlagrhythmus zu ändern. Danach Test wieder ausschalten. Du musst die beiden pulsabhängigen Lautstärkewerte dafür nicht verändern.

Die Gesamtlautstärke multipliziert den Pegel: 50 % halbiert ihn, 200 % verdoppelt ihn. Das bedeutet nicht, dass der Ton subjektiv genau halb oder doppelt so laut klingt. Der Ausgangspegel ist auf 100 % begrenzt, damit das erzeugte Signal nicht übersteuert. Bei bereits hohen Anfangs- oder Maximallautstärken kann diese Grenze deshalb früher erreicht sein.

## Tempo und Klang

- 100 BPM: ein vollständiger Herzschlagzyklus etwa alle 0,60 Sekunden.
- 120 BPM: ein vollständiger Herzschlagzyklus alle 0,50 Sekunden.
- 150 BPM: ein vollständiger Herzschlagzyklus alle 0,40 Sekunden.

Ein Zyklus besteht aus einem dumpfen **„dum-dum“**. Dieses Paar ist ein Herzschlag, nicht zwei gezählte Schläge. Das Addon verwendet keinen zusätzlichen Tempo-Multiplikator. Neue BPM-Werte ändern die nächsten Schlagabstände; der Klang selbst behält seine Tonhöhe.

Die Lautstärke wird weich verändert. Das Tempo orientiert sich unabhängig davon direkt am neuesten Messwert. Der Klang wird im Addon selbst erzeugt; es gibt keine fremde Tonaufnahme und keinen Download von Audiodateien.

## Grenze der aktuellen Schnittstelle

Die dokumentierte Schnittstelle liefert BPM, keine Zeitpunkte einzelner Herzschläge. Der Klang folgt deshalb dem **gemessenen Pulstempo**, ist aber nicht exakt mit dem tatsächlichen Herzschlag synchronisiert und bildet keine einzelnen unregelmäßigen Schlagabstände nach. Dieser Erweiterungswunsch steht auch in `WISHES.md`.

Zwischen Messwerten wird der letzte gültige BPM-Wert verwendet. Erst nach mindestens 60 Sekunden ohne neue Daten blendet der Ton aus; damit stören übliche Abstände von 1–5 Sekunden und kurze Lücken von 10–30 Sekunden den Rhythmus nicht. Während die App geschlossen ist, spielt das Addon nicht.

## Sofort testen

**Ohne Sensor:** `Test` einschalten. Bei den Standardwerten hörst du zwei vollständige Herzschlagzyklen pro Sekunde. Nach dem Ausschalten wartet das Addon auf einen neuen Pulswert.

**Schwelle und Lautstärke:** `Test` ausschalten und auf der Addon-Seite **Try it out → Through the zones** starten. Unter 100 BPM bleibt es still; ab 100 beginnt der Herzschlag. Beim weiteren Anstieg wird er lauter und folgt dem gemeldeten BPM-Tempo. **Heart rate rises** funktioniert bei der Standardgrenze ebenfalls, wenn die Simulation diese Grenze erreicht.

Stummschalten, 0 % Gesamtlautstärke und 0 % Maximallautstärke gelten auch im Test. Wenn nichts zu hören ist, diese Einstellungen, die Sound-Berechtigung und den Windows-Lautstärkemixer prüfen. Fehlermeldungen findest du auf der Addon-Seite im Log; dort gibt es auch einen Neustart-Button.

## Berechtigungen und Daten

| Berechtigung | Zweck |
| --- | --- |
| `heartRate` | Den aktuellen BPM-Wert empfangen. |
| `sound` | Den Herzschlag lokal über Web Audio abspielen. |

**Netzwerk-Hosts: keine.** Das Addon speichert keine Pulsdaten und verwendet weder Mikrofon noch Kamera. Die Einstellungen verwaltet die App.

## Dateien und Prüfung

`addon.json` und `main.js` bilden das Addon. `AGENTS.md` enthält die mitgelieferte Anleitung mit dem angepassten Auftrag; `WISHES.md` beschreibt die fehlenden Herzschlag-Zeitstempel. Autor: **7r1star**, Lizenz: **MIT**.

Die Steuerlogik wird gegen eine nachgebildete HypeRate- und Web-Audio-Schnittstelle geprüft: Startgrenze, BPM-Abstände, Lautstärkeverlauf, Signalpausen, Test, Stummschalten und Aufräumen. Das ersetzt keinen Hörtest in der tatsächlichen Windows-Beta.

Made for [HypeRate Desktop](https://www.hyperate.io), your heart rate in games and streams.
