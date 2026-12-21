# NPV — Net Possession Value (2026–27 NBA)

A player impact metric built from this season's play-by-play. Every number is in **points per 100 possessions compared with a league-average player (0)**.

```
NPV = O-Eff + O-Poss + D-Eff + D-Poss
```

| Part | Meaning | How it's measured |
|---|---|---|
| **O-Eff** | Points his team scores per chance while he's on court, above average | Lineup regression (adjusted for teammates and opponents) |
| **O-Poss** | Extra scoring chances he wins or keeps for his team | Event credit: offensive rebounds, avoiding turnovers, committing offensive fouls (−) |
| **D-Eff** | Points the opponent scores per chance while he's on court, below average | Lineup regression (adjusted for teammates and opponents) |
| **D-Poss** | Opponent chances he ends or takes away | Event credit: defensive rebounds (above expected), steals, blocks, charges drawn |

**Why the parts add up cleanly:** a team's points = chances × points per chance. The Eff parts measure points per chance and the Poss parts measure the number of chances, so nothing is counted twice. NPV rates individuals and is not fitted to team net ratings.

**Two versions:**
- **Rate:** per 100 possessions, for comparing players fairly.
- **Per game:** rate × his possessions per game ÷ 100, showing his real impact in the minutes he plays.

A **replacement-level** figure is also shown: value above this season's sub-400-possession players.

---

## Data

- **Source:** ESPN's public play-by-play (the `summary` endpoint the wins model already uses). One download per game, cached, with new games only each day.
- **Checked on a real game (21 Dec 2026).** ESPN has:
  - every shot (with court coordinates), make or miss, and the assister;
  - offensive and defensive rebounds, including team rebounds;
  - turnovers by type, and who stole the ball;
  - blocks (blocker and shooter), fouls by type, and free throws;
  - substitutions and starters, so the five players on court can be rebuilt for every play.
- **Gaps:**
  - ESPN doesn't name who **drew** a foul. For shooting fouls it's the free-throw shooter, which can be inferred.
  - **Charges and non-shooting fouls drawn** have no named player. Following the rule for team-only events, they're spread across the players on court. The lineup regression still credits the right players over time.

## Definitions

- **Chance:** starts on any change of possession **or an offensive rebound**, which counts as a new chance. It ends on a made shot (or the last free throw), a defensive rebound, a turnover or the end of a period.
- **Value of a chance:** expected points depend on how it starts. After a steal is worth more than after a made basket, which is worth more than after a dead ball. These values are measured from this season's data.
- **Event credit (Poss parts):**

| Event | Credit |
|---|---|
| Offensive rebound | + the value of the new chance, split with the shooter's miss context |
| Turnover | − the value of the opponent's resulting chance; **live-ball turnovers cost more** (they lead to fast breaks) |
| Offensive foul committed | O-Poss − |
| Offensive foul drawn (charge) | D-Poss +, spread across the five defenders |
| Defensive rebound | + only the share **above the expected rate**; most rebounds would have been the team's anyway |
| Steal | D-Poss + |
| Block | Credit **counts more when the defence recovers the ball** |
| Team-only events (team rebounds, shot-clock violations) | Spread across the five players on court |

- **Assists:** the passer gets a share of the made basket's value (about a third, tuned from the data); the shooter gets the rest. This feeds the box prior for O-Eff.
- **Fouls drawn** count towards O-Eff, through the free throws they produce.

## Adjustments

- **Teammates and opponents:** the Eff parts come from a ridge regression on lineup stints (every player's offence and defence at once).
  - The Poss parts are two regressions, turnovers and rebounds, each with its own strength (six-factor style).
  - Strength is twice the cross-validated value, so a good team's margin isn't spread across everyone on it.
  - Players on bad teams still have room to prove themselves.
- **Priors:** each player starts from a prior built from **this season's box score**, before the lineup data takes over.
  - The prior itself is blended with **replacement level** until it earns trust: about half box score by 1,000 possessions, 80% by 2,000.
  - Offence prior: true shooting split into **shot profile** (expected points of his shot mix, full weight) and **shooting above expectation** (half weight at ~800 true-shot attempts), points created by assists, usage and offensive rebounds. Raw points and attempts are not used.
  - O-Poss prior: **ball security against usage** (turnovers per use compared with what's normal at his usage), offensive rebounds, assists.
- **This season first, with time decay:** last season's chances are in the regressions at 0.15 weight each (about 70% this season for a regular in December, ~90% by April). They help separate current teammates because last season's lineups differed.
- **Overlapping pairs:** a player who shares most of his possessions with a stronger teammate (by prior) gets extra pull toward his own prior (1x at 30% shared, up to 3x at 100%), so a pair's together-effect goes to the stronger player.
- **Spread:** each side is widened to the spread of a fit at the plain cross-validated strength (one multiplier around the average, order unchanged). No calibration to held-out margins, nothing fitted to or checked against team net ratings (dropped 21 Dec 2026).
- **Opponent strength:** built in, because the regression includes the opposing five.
- **Shooting luck:**
  - Opponents' free-throw % is treated as pure luck (no credit or blame to defenders).
  - Opponents' 3-point % is treated as about half luck.
  - A player's own shooting counts as it happened.
- **Garbage time removed:** a margin over 20 points with under 5 minutes left in the 4th quarter (or overtime equivalent).
- **Players:** everyone who has played.

## Output

- **Public dashboard on GitHub Pages**, in a new public repo (`ryanosborn001/nba-npv`), styled like the projections site. Pages:
  - **Leaderboard:** sortable by NPV or any part; rate or per-game; replacement-level toggle; team filter.
  - **Player profile:** click any player for his four parts, the per-game version, a season trend (from daily snapshots), and his main contributions (rebounds, turnovers, steals and so on).
  - **Team page:** each team's players' NPV added up (not compared with net rating).
  - **About:** the method in plain words.
- **Private check (not published):** comparison with OpenRAPM, used only to list outliers for you to review. OpenRAPM numbers never appear on the public site.
- **Daily update** at 6:10 pm Melbourne time, a few minutes after the projections run.
- **Publishing:** on (`publish: true`). Each daily run commits and pushes `docs/` to GitHub Pages (approved 21 Dec 2026).

## Validation

1. **Data checks every run:**
   - points rebuilt from play-by-play match the box score in every game;
   - minutes from the rebuilt lineups match the box score;
   - exactly 5 players on court for each team at all times;
   - every chance ends once.
2. **OpenRAPM by rank:** rank correlation, rank gaps and within-team rank agreement (private), plus held-out game prediction, to test changes.

## Build stages

| Stage | What's built |
|---|---|
| **0** | Folder, spec, R project setup (this) |
| **1** | Data: download and cache play-by-play, parse events, rebuild lineups and chances, data checks |
| **2** | Chance values and event credit: O-Poss and D-Poss |
| **3** | Box prior and lineup regression: O-Eff and D-Eff, with shooting-luck and garbage-time handling; replacement level; per-game version |
| **4** | Validation: OpenRAPM rank comparison and outlier list for your review |
| **5** | Dashboard: leaderboard, player profiles, team pages, About |
| **6** | Daily automation and public publishing (after your approval) |

Language: R (data.table, glmnet), reusing patterns from the wins model but with no shared code, so this project stands alone.

Credits on the site: play-by-play from ESPN's public data.
