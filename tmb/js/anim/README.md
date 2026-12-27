# Bodies

Animation for anything with bones: it knows what a body is made of, reacts to what is done to it, and falls when it is killed.
Nothing here knows about this game, three.js or a browser. `js/flesh.js` is the only file that joins the two.

    a pose (sums, a clip, a bake) --> struck --> thrown --> stepped, or holding on --> held to its joints --> what is drawn
                                          \-> dead, or flung: ragdoll, still trying to be that pose --> and back again

| File | What it is |
|---|---|
| `anatomy.js` | roles, joint limits, weights; which rig is which, and a guess at one it has never seen |
| `react.js` | blows, balance and stepping, clutching, follow-through, the way into and out of a fall |
| `step.js` | where the next foot goes and where the last one stays: any number of legs, any animation |
| `hold.js` | hands and feet on what is not the floor: a wall climbed, an edge pulled over, a surface clung to, a wall run along, kicked off, a rope |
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

## Holding on

`hold.js` is the one place where the limbs come first and the body after them. Give `react.run` a `grip` in `st` and nothing else changes; take it away and each limb goes back to what is posed, over a moment.

    st.grip = { kind: "climb", vy, left }                 // up the wall ahead, which it finds; left: how much climb there is still in it, 0..1
    st.grip = { kind: "edge", x, z, fx, fz, top }         // over a ledge, from (x, z), going (fx, fz). Without those it finds the ledge
    st.grip = { kind: "cling", n, q, arm }                // stuck to a wall or a ceiling with normal n (or the nearest), wound up q
    st.grip = { kind: "ride", n, side, floor }            // along a wall: slid along, one sole and one palm, at any pace
    st.grip = { kind: "kick", n }  { kind: "rope", x, y, z }

- **Up a wall** it is a run stood on end: a hand and the boot across from it work together, then a moment when nothing holds, then the other two. `CLIMB` and the phase in `climb` are the whole of the rhythm; try a change with `--shots`, from the side as well as from behind.
- **A limb** is loose, reaching, holding or sliding (`S.limbs[i].m`, 0 to 3; `c` is where, in the world). What holds does not move. What can no longer hold says so by sliding for a picture, and lets go.
- **Where to** is found with a ray for when the limb will get there, not for now; if there is nothing there, near there (`find`).
- **The bend** (`bend`) puts the pads of the fingers, the toe of a boot or the ball of a foot on the point exactly, elbow and knee folding only as they fold, turned about to stay inside what `anatomy.js` allows.
- **Sizes** are shares of its own arm and leg. `SIZE.of(figure)` says how large its hands and feet are beside a grown person's.
- **Another movement** is a function in `DO`: put the hips (`S.P`), the turn of the body (`S.T`) and of the back (`S.B`) where you want them, and tell each limb to `reach`, stay, or be `loose`; say how it is turned (`facing`) and where its elbow or knee points (`pole`).
- Two-legged bodies with two arms only. `node tools/holds.mjs` measures all of it, `--shots` and `--film` show it.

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
