// Campaign framing for the seven stops. Coordinates are percentages of the campaign map.
export const CAMPAIGN = {
  company: 'Fox Company',
  commander: 'Captain Ellis',
  title: 'The Road North',
  intro: 'June to November 1944. You are Captain Ellis. Fox Company walks from the Normandy beaches to the Scheldt, one city at a time.',
};

export const CITIES = {
  1: {
    x: 24, y: 12, date: '7 June 1944', region: 'Normandy',
    briefing: 'The drop was scattered, but Fox Company is together in Sainte-Mère. German troops are counter-attacking from the east. Hold the houses and the yellow square until the forces from the beaches can link up.',
    debrief: 'The counter-attack broke on the hedgerows. The road inland is open. Hill 112 is next, and the enemy already sits on the crest.',
    loss: 'The village is overrun. Gather whoever is left and hold the line again before the counter-attack hardens.',
  },
  2: {
    x: 40, y: 26, date: '28 June 1944', region: 'Normandy',
    briefing: 'Operation Epsom. Hill 112 looks down on the Odon valley, and whoever holds the yellow crest shoots farther. Do not walk up the open slope if a wood or a flank will do.',
    debrief: 'The crest is yours. Caen is still a fortress of streets. March the company north into the city.',
    loss: 'The hill throws you back. Rest the company and go again. The valley stays under their guns until the crest falls.',
  },
  3: {
    x: 26, y: 40, date: '9 July 1944', region: 'Normandy',
    briefing: 'Caen is a grid of stone. Hold the yellow square while the enemy tries to push you out. Machine guns and snipers belong inside houses. Tanks own the open streets.',
    debrief: 'The square holds. South of the city the Orne still bars the road. The bridges are the only honest way across.',
    loss: 'They drive you out of the square. Pull back, rearm, and take the streets again.',
  },
  4: {
    x: 46, y: 52, date: '8 August 1944', region: 'Normandy',
    briefing: 'Two bridges and a shallow ford cross the Orne. The yellow town on the far bank is the objective. The water is a wall. Cross under guns and smoke, or the company dies in the open.',
    debrief: 'You are over the river. The enemy is falling back toward the Falaise Gap, and the gap is closing. Punch through before it shuts.',
    loss: 'The crossing fails. The far bank is still theirs. Reform and try the bridges again.',
  },
  5: {
    x: 34, y: 64, date: '17 August 1944', region: 'Normandy',
    briefing: 'The Falaise Gap is a corridor of fields and one good road. Capture the yellow ground on the far side and the pocket is cut. Expect them to hold the road, then counter-attack late.',
    debrief: 'The Gap is closed behind you. Fox Company turns north with the army, toward Belgium and the port of Antwerp.',
    loss: 'The corridor stays open and their columns slip east. Attack the gap again.',
  },
  6: {
    x: 58, y: 72, date: '4 September 1944', region: 'Belgium',
    briefing: 'Antwerp’s docks are the prize, and the enemy wants them back. Hold the yellow dockside until relief arrives. Supply you earned in Normandy is riding with the company train.',
    debrief: 'The docks are secure. One gate remains: the island of Walcheren, and the single causeway that leads onto it.',
    loss: 'They retake the dock. The port is useless until you hold it. Try the line again.',
  },
  7: {
    x: 46, y: 84, date: '1 November 1944', region: 'The Scheldt',
    briefing: 'This is the finale. The causeway is one road over the water into Walcheren. Take the yellow town at the end and the Scheldt is open. Spend what the company has saved.',
    debrief: 'Walcheren falls. The Scheldt is clear, and Fox Company has walked from the beaches to the North Sea. Captain Ellis stands the men down.',
    loss: 'The causeway is a killing ground today. Pull the company back and cross again when the guns are ready.',
  },
};
