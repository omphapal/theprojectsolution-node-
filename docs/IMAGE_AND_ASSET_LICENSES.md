# Image and asset licences

## Summary

- **17 licensed photographs** from Wikimedia Commons (10 CC0, 5 CC BY-SA, 2 CC BY), each with author, licence and source recorded below. They are also listed with attribution on the public page `/credits`, which the footer links to.
- **No AI-generated images.** No image-generation tool was available in the environment used for this work, so none was used or claimed.
- Photos are **representative** of technologies and student work. They are never presented as a picture of a specific catalogue project. Project pages show the caption "Representative photo — not a picture of the delivered project", and card alt text begins "Representative photo:".

## Photographs (`public/images/photos/*.webp`)

Source files were downloaded as 1600px renditions through the Wikimedia Commons API (licence metadata read from `extmetadata`), then converted to WebP (quality 72) with `scripts/optimise-photos.cjs`. `next/image` serves responsive AVIF/WebP sizes from these masters. Registry with alt text: `src/data/photos.ts`.

| File | Subject | Author | Licence | Source |
|---|---|---|---|---|
| arduino-uno.webp | Arduino Uno board | JrawX | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Arduino_Uno_board.jpg) |
| arduino-dht11.webp | Arduino + DHT11 sensor | Edwiyanto | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Arduino_uno_dht11.jpg) |
| esp32-devboard.webp | ESP32 dev board | Ubahnverleih | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:ESP32_Espressif_ESP-WROOM-32_Dev_Board_(2).jpg) |
| nodemcu.webp | NodeMCU ESP8266 | Vowstar | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:NodeMCU_DEVKIT_1.0.jpg) |
| raspberry-pi-lights.webp | Raspberry Pi 4, coloured light | ReadyPlayerEmma | CC BY-SA 2.0 | [Commons](https://commons.wikimedia.org/wiki/File:Raspberry_Pi_4_Model_B_With_Fancy_Lights_%5E_%5E_(50642601981).png) |
| raspberry-pi-switch.webp | Raspberry Pi on a network switch | RAIL P (RAIL.PHOTOGRAPHY) | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Raspberry_Pi_4_on_a_network_switch.jpg) |
| code-monitor.webp | Code on a monitor | Markus Spiske | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Code_on_computer_monitor_(Unsplash).jpg) |
| coding-laptop.webp | Laptop with code editor | Goran Ivos | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Coding_(Unsplash).jpg) |
| college-lab.webp | Vignan Degree College computer lab (India) | Arjuna Rao Chavala | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:VignanDegreeCollegeComputerLab.jpg) |
| college-lab-2.webp | Students at a college computer (India) | A Anesh | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Computer_lab_at_vgdc.jpg) |
| drone-prototype.webp | Quadcopter prototype, University of Tokyo | Syced | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Quadcopter_drone_prototype_at_Komaba_Campus,_University_of_Tokyo.jpg) |
| drone-flight.webp | Camera drone in flight | Josh Sorenson | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Quadcopter_camera_drone_in_flight.jpg) |
| phone-hand-2.webp | Smartphone in hand | NeONBRAND | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Smartphone_in_Hand_(Unsplash).jpg) |
| robot-arm.webp | Student-built robotic hand | Луната1999 | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:%D0%A0%D0%BE%D0%B1%D0%BE%D1%82%D1%81%D0%BA%D0%B0_%D1%80%D0%B0%D0%BA%D0%B0_(2).jpg) |
| line-follower.webp | Line-following robot (IIT Patna) | Celesta IITPatna | CC BY-SA 4.0 | [Commons](https://commons.wikimedia.org/wiki/File:Line_Follower.jpg) |
| home-lab.webp | Electronics lab bench | Jason Stephens | CC BY 2.0 | [Commons](https://commons.wikimedia.org/wiki/File:Home_Electronics_Lab.jpg) |
| soldering-bench.webp | Soldering workbench | Windell Oskay | CC BY 2.0 | [Commons](https://commons.wikimedia.org/wiki/File:Soldering_workbench.jpg) |

**Licence obligations.** CC0 has none. CC BY / BY-SA require attribution (given on `/credits` with author, licence link and source). BY-SA adaptations (here: resizing and WebP conversion) are shared under the same licence; the converted files in `public/images/photos/` carry the same licence as their source.

**Candidates reviewed and rejected:** a school-children robotics photo (wrong audience), a robotics competition arena (not representative), and an iPhone close-up (Apple branding next to Android projects would mislead).

## Other assets

| Asset | Origin | Licence / rights |
|---|---|---|
| `public/brand/*` (logo, mark, icons, social image) | The Project Solution | Owned by the business; unchanged |
| WebGL glass shapes (`src/components/three/HeroOrbs.tsx`) | Procedural geometry written for this site | Part of this codebase |
| Icons | `lucide-react` | ISC |
| WhatsApp glyph | Inline SVG path of the WhatsApp mark, used only to identify WhatsApp chat actions | Used for linking to WhatsApp chat |
| Fonts: Bricolage Grotesque, DM Sans, JetBrains Mono | Google Fonts via `next/font` (self-hosted) | SIL Open Font License 1.1 |

## Removed in this redesign

The original SVG project illustrations (`ProjectArt`) were replaced by photography, and the component was deleted. The earlier Unsplash stock set had already been removed (records in `docs/archive/`).

## Adding real project media

Upload authentic screenshots, demo videos and hardware photos per project in the admin (`thumbnailUrl`, `gallery`, `videoUrl`). A project's own thumbnail automatically replaces the representative photo on its cards and page hero. Record source, author, licence and attribution requirements here for anything not owned by the business.
