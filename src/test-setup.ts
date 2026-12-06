// Runs before every spec file. Deck specs never render the real SwarmViz scene (SwarmViz tests that); the stage's
// <svz-fleet> is a stub everywhere, whichever spec reaches the Fleet page first.
import { defineStubFleet } from './app/features/fleet/fleet-stage.stub';

defineStubFleet();
