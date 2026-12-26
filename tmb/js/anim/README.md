# Bodies

Animation for anything with bones: it knows what a body is made of, reacts to what is done to it, and falls when it is killed.
Nothing here knows about this game, three.js or a browser. `js/flesh.js` is the only file that joins the two.

    a pose (sums, a clip, a bake) --> struck --> thrown --> stepped --> held to its joints --> what is drawn
                                          \-> dead, or flung: ragdoll, still trying to be that pose --> and back again

| File | What it is |
|---|---|
| `anatomy.js` | roles, joint limits, weights; which rig is which, and a guess at one it has never seen |
| `react.js` | blows, balance and stepping, clutching, follow-through, the way into and out of a fall |
| `step.js` | where the next foot goes and where the last one stays: any number of legs, any animation |
| `ragdoll.js` | rigid pieces, joints, muscles, ground; a table of reflexes by kind of body |

## Using it

A figure is `{ root, bones, scale }`. Bones need `position`, `quaternion`, `parent` and `userData.rest`, and stand unturned at rest, facing -z.

    import * as react from "./anim/react.js";
    Object.assign(react.ENV, { now: () => time, eye: camera.position, ragdoll: () => setting });
    react.setWorld({ height, ray });              // the ground, and one ray

    poseItHoweverYouLike(figure);                 // what it means to do
    react.run(figure, { dead, loose, ground }, dt); // the body it has to do it with

To hit it, raise `figure.hitN` and set `hitP` (0..1), `hitA` (from which side, 0 is ahead) and `hitY` (how high). To kill it, give `dead` in seconds, counting up. Counting down gets it up again.
A two-legged walker asks `react.poise()` before it places its feet, and is told where they have to go.

## Adding to it

- **A new creature on a known skeleton**: nothing to do.
- **A new skeleton**: nothing, if `guess()` reads it right (print `bodyOf(figure).role`). If not, `know(P, "quad", [role, role, ...])`.
- **A new sort of joint**: a line in `ROLE`: its limits, weight, roundness, looseness and quickness.
- **A new reflex**: a function in `REFLEX`, which leans on `ask` (a turn for a joint), `aim` (point a bone) and `K` (how hard a muscle pulls).

## Where it comes from

- NaturalMotion's Euphoria, for the idea: animation as a rule, and a simulated body that goes on trying for the seconds that matter.
- Müller and others, *Detailed Rigid Body Simulation with Extended Position Based Dynamics*, 2020: the solver, and swing and twist.
- Jakobsen, *Advanced Character Physics*, 2001: keeping the speed the animation had, and distances instead of self-collision.
- Zordan and Hodgins, *Motion capture-driven simulations that hit and react*, 2002: slack where it is struck, and strength coming back.
- Pratt and others, the capture point: where a foot has to go to stop a fall.
- Goniometry: Luttgens and Hamilton for people; a 2019 study of French bulldogs (PMC6923198) for four legs.
