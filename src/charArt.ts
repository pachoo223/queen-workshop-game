// Character cutouts extracted from the player's own redrawn character
// sheet (workspace/user/files/DA49516C-...-photo-E68F6AD3-....jpg, white
// background, labelled grid, supplied 2026-12-17): each character was
// cut out from the sheet, white background and labels removed, edges
// decontaminated so there is no white halo on the dark map, and saved
// at 480px tall under client/src/assets/charart-<type>.webp.
//
// The sheet covers all 13 room types (standard, stocking, corset,
// leather, latex, maid, bunny, robot, office, miko, equestrian,
// vacuum, vip) plus the cleaner/receptionist staff and the three
// arrival uniforms. Leather is the silver-haired black leather
// outfit as redrawn (superseding the earlier sealed-hood design);
// vacuum keeps its vacuum bag. The five room types not on the sheet
// (kigu, balloon, fursuit, ballet, mirror) were permanently deleted
// at the player's instruction, rooms and characters alike.

import type { RoomType } from "./gameData";
import standardArt from "./assets/charart-standard.webp";
import stockingArt from "./assets/charart-stocking.webp";
import corsetArt from "./assets/charart-corset.webp";
import leatherArt from "./assets/charart-leather.webp";
import latexArt from "./assets/charart-latex.webp";
import maidArt from "./assets/charart-maid.webp";
import bunnyArt from "./assets/charart-bunny.webp";
import robotArt from "./assets/charart-robot.webp";
import officeArt from "./assets/charart-office.webp";
import mikoArt from "./assets/charart-miko.webp";
import equestrianArt from "./assets/charart-equestrian.webp";
import vacuumArt from "./assets/charart-vacuum.webp";
import vipArt from "./assets/charart-vip.webp";
import classicUniformArt from "./assets/charart-uniform-classic.webp";
import modernUniformArt from "./assets/charart-uniform-modern.webp";
import casualUniformArt from "./assets/charart-uniform-casual.webp";

export const CHARACTER_ART: Partial<Record<RoomType, string>> = {
  standard: standardArt as string,
  stocking: stockingArt as string,
  corset: corsetArt as string,
  leather: leatherArt as string,
  latex: latexArt as string,
  maid: maidArt as string,
  bunny: bunnyArt as string,
  robot: robotArt as string,
  office: officeArt as string,
  miko: mikoArt as string,
  equestrian: equestrianArt as string,
  vacuum: vacuumArt as string,
  vip: vipArt as string,
};

// Arrival school-uniform looks from the same redrawn sheet
// （校服・經典 / 校服・現代： red hair, grey blazer, red ribbon, grey
// pleated skirt as drawn; 校服・休閒： silver hair, white shirt, black
// sweater vest, red plaid skirt, black thigh-highs). A new guest
// wears one of these from the entrance through reception and the
// walk to her room, changes into the room outfit only inside the
// room, and changes back into the same uniform look to leave —
// unless she loved the room (satisfaction >= 85), in which case
// she leaves still wearing the room outfit.
export type UniformLook = "classic" | "modern" | "casual";

export const UNIFORM_LOOKS: UniformLook[] = ["classic", "modern", "casual"];

export const UNIFORM_ART: Record<UniformLook, string> = {
  classic: classicUniformArt as string,
  modern: modernUniformArt as string,
  casual: casualUniformArt as string,
};

// In-room activity pose illustrations: five distinct poses per
// character (index matches ROOM_ACTIVITIES in App.tsx), generated
// as green-screen pose sheets anchored to the player's redrawn
// character sheet, chroma-keyed and sliced to pose-<type>-<n>.webp.
// Equestrian and vacuum pose sheets could not be generated, so
// those two rooms use activity prop illustrations instead and
// have no entry here.
import poseStandard0 from "./assets/pose-standard-0.webp";
import poseStandard1 from "./assets/pose-standard-1.webp";
import poseStandard2 from "./assets/pose-standard-2.webp";
import poseStandard3 from "./assets/pose-standard-3.webp";
import poseStandard4 from "./assets/pose-standard-4.webp";
import poseStocking0 from "./assets/pose-stocking-0.webp";
import poseStocking1 from "./assets/pose-stocking-1.webp";
import poseStocking2 from "./assets/pose-stocking-2.webp";
import poseStocking3 from "./assets/pose-stocking-3.webp";
import poseStocking4 from "./assets/pose-stocking-4.webp";
import poseCorset0 from "./assets/pose-corset-0.webp";
import poseCorset1 from "./assets/pose-corset-1.webp";
import poseCorset2 from "./assets/pose-corset-2.webp";
import poseCorset3 from "./assets/pose-corset-3.webp";
import poseCorset4 from "./assets/pose-corset-4.webp";
import poseLeather0 from "./assets/pose-leather-0.webp";
import poseLeather1 from "./assets/pose-leather-1.webp";
import poseLeather2 from "./assets/pose-leather-2.webp";
import poseLeather3 from "./assets/pose-leather-3.webp";
import poseLeather4 from "./assets/pose-leather-4.webp";
import poseLatex0 from "./assets/pose-latex-0.webp";
import poseLatex1 from "./assets/pose-latex-1.webp";
import poseLatex2 from "./assets/pose-latex-2.webp";
import poseLatex3 from "./assets/pose-latex-3.webp";
import poseLatex4 from "./assets/pose-latex-4.webp";
import poseMaid0 from "./assets/pose-maid-0.webp";
import poseMaid1 from "./assets/pose-maid-1.webp";
import poseMaid2 from "./assets/pose-maid-2.webp";
import poseMaid3 from "./assets/pose-maid-3.webp";
import poseMaid4 from "./assets/pose-maid-4.webp";
import poseBunny0 from "./assets/pose-bunny-0.webp";
import poseBunny1 from "./assets/pose-bunny-1.webp";
import poseBunny2 from "./assets/pose-bunny-2.webp";
import poseBunny3 from "./assets/pose-bunny-3.webp";
import poseBunny4 from "./assets/pose-bunny-4.webp";
import poseRobot0 from "./assets/pose-robot-0.webp";
import poseRobot1 from "./assets/pose-robot-1.webp";
import poseRobot2 from "./assets/pose-robot-2.webp";
import poseRobot3 from "./assets/pose-robot-3.webp";
import poseRobot4 from "./assets/pose-robot-4.webp";
import poseOffice0 from "./assets/pose-office-0.webp";
import poseOffice1 from "./assets/pose-office-1.webp";
import poseOffice2 from "./assets/pose-office-2.webp";
import poseOffice3 from "./assets/pose-office-3.webp";
import poseOffice4 from "./assets/pose-office-4.webp";
import poseMiko0 from "./assets/pose-miko-0.webp";
import poseMiko1 from "./assets/pose-miko-1.webp";
import poseMiko2 from "./assets/pose-miko-2.webp";
import poseMiko3 from "./assets/pose-miko-3.webp";
import poseMiko4 from "./assets/pose-miko-4.webp";
import poseVip0 from "./assets/pose-vip-0.webp";
import poseVip1 from "./assets/pose-vip-1.webp";
import poseVip2 from "./assets/pose-vip-2.webp";
import poseVip3 from "./assets/pose-vip-3.webp";
import poseVip4 from "./assets/pose-vip-4.webp";

export const POSE_ART: Partial<Record<RoomType, string[]>> = {
  standard: [poseStandard0 as string, poseStandard1 as string, poseStandard2 as string, poseStandard3 as string, poseStandard4 as string],
  stocking: [poseStocking0 as string, poseStocking1 as string, poseStocking2 as string, poseStocking3 as string, poseStocking4 as string],
  corset: [poseCorset0 as string, poseCorset1 as string, poseCorset2 as string, poseCorset3 as string, poseCorset4 as string],
  leather: [poseLeather0 as string, poseLeather1 as string, poseLeather2 as string, poseLeather3 as string, poseLeather4 as string],
  latex: [poseLatex0 as string, poseLatex1 as string, poseLatex2 as string, poseLatex3 as string, poseLatex4 as string],
  maid: [poseMaid0 as string, poseMaid1 as string, poseMaid2 as string, poseMaid3 as string, poseMaid4 as string],
  bunny: [poseBunny0 as string, poseBunny1 as string, poseBunny2 as string, poseBunny3 as string, poseBunny4 as string],
  robot: [poseRobot0 as string, poseRobot1 as string, poseRobot2 as string, poseRobot3 as string, poseRobot4 as string],
  office: [poseOffice0 as string, poseOffice1 as string, poseOffice2 as string, poseOffice3 as string, poseOffice4 as string],
  miko: [poseMiko0 as string, poseMiko1 as string, poseMiko2 as string, poseMiko3 as string, poseMiko4 as string],
  vip: [poseVip0 as string, poseVip1 as string, poseVip2 as string, poseVip3 as string, poseVip4 as string],
};
