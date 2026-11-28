# Krabbels demo

Een kind tekent een Krabbel op de iPad en speelt ermee in de wereld.

| Map | Wat |
| --- | --- |
| `ipad/` | De tekenpagina: tekenen, benen en stickers kiezen, versturen. |
| `wereld/` | Het spel (2D en 3D). De Krabbel loopt vanzelf. Bij een brug, helling of ladder doe je de beweging en tekent Puntje het in. Bij een blok spring je, onder een balk buk je. |
| `lib/` | Gedeelde code: bewegingsherkenning (`femto/`, uit het Femto-spel) en het vervormde silhouet (`silhouet-lab/`, `silhouet-lab-2/`). |

## Starten

Het moet via een webserver draaien (geen `file://`), bijvoorbeeld:

```
python3 -m http.server 8000
```

Open daarna http://localhost:8000. Op GitHub Pages werkt het ook.

## Testen met twee tabbladen

De tekenpagina stuurt de tekening via een `BroadcastChannel` naar de wereld. Dat werkt tussen tabbladen van
dezelfde browser, op hetzelfde adres. De laatste tekening wordt ook bewaard, zodat een wereld die je later
opent ze meteen heeft. Met `?placeholder` speel je met de oude Krabbel.

## Bewegingen

- **Webcam** (standaard): MediaPipe Pose, van een CDN (internet nodig).
- **Femto Bolt**: `wereld/?bron=femto` (de brug moet draaien op `ws://localhost:8765`).
- **Toetsen**: `B` armen wijd, `L` armen omhoog, `K` bukken (ingedrukt houden), `J` springen.
- Springen en bukken gebeuren op de plekken met twee losse ankers: over het blok of de potloden, onder het potlood aan touwen.
- `?geencamera` start zonder webcam, `?handmatig` zonder automatische piloot (`M` wisselt).
- `?level=3` start bij level 3 (ook met `&3d`).

3D laadt Three.js van een CDN.
