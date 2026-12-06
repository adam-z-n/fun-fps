import { lockPointer, multiplierFor, useGame } from './store'
import { isTouch } from './input'
import { unlockAudio } from './audio'
import { TouchControls } from './TouchControls'
import { ScoreTable } from './ScoreTable'
import { boardOf, formatTime, modeOf, rating } from './scores'
import { MODES, MODE_ORDER } from './modes'
import { DefenseHud } from './defense/DefenseHud'
import { GauntletHud } from './gauntlet/GauntletHud'
import { levelById } from './gauntlet/levels'
import { DIFFICULTIES, DIFFICULTY_ORDER } from './difficulty'

function ModePicker() {
  const mode = useGame((s) => s.mode)
  const setMode = useGame((s) => s.setMode)
  return (
    <div className="modes" role="radiogroup" aria-label="Game mode">
      {MODE_ORDER.map((m) => (
        <button key={m} role="radio" aria-checked={m === mode} className={m === mode ? 'on' : ''} onClick={() => setMode(m)}>
          <b>{MODES[m].label}</b>
          <small>{MODES[m].blurb}</small>
        </button>
      ))}
    </div>
  )
}

function DifficultyPicker() {
  const difficulty = useGame((s) => s.difficulty)
  const setDifficulty = useGame((s) => s.setDifficulty)
  return (
    <div className="difficulty" role="radiogroup" aria-label="Difficulty">
      {DIFFICULTY_ORDER.map((d) => (
        <button
          key={d}
          role="radio"
          aria-checked={d === difficulty}
          className={`${d} ${d === difficulty ? 'on' : ''}`}
          onClick={() => setDifficulty(d)}
        >
          <b>{DIFFICULTIES[d].label}</b>
          <small>{DIFFICULTIES[d].blurb}</small>
        </button>
      ))}
    </div>
  )
}

/** High scores for the selected mode and difficulty only, so runs are compared like for like. */
function Leaderboard({ highlight, limit }: { highlight?: number; limit: number }) {
  const difficulty = useGame((s) => s.difficulty)
  const mode = useGame((s) => s.mode)
  const level = useGame((s) => s.levelId)
  const board = boardOf({ mode, difficulty, level })
  const scores = useGame((s) => s.highScores).filter((r) => boardOf(r) === board)
  if (!scores.length) return null
  return (
    <>
      <h2>
        High scores · {mode === 'gauntlet' ? levelById(level).name : MODES[mode].label} · {DIFFICULTIES[difficulty].label}
      </h2>
      <ScoreTable scores={scores} highlight={highlight} limit={limit} mode={mode} />
    </>
  )
}

function Results() {
  const r = useGame((s) => s.lastResult)
  const all = useGame((s) => s.highScores)
  if (!r) return null
  const scores = all.filter((x) => boardOf(x) === boardOf(r))
  const defense = modeOf(r) === 'defense'
  const gauntlet = modeOf(r) === 'gauntlet'
  const rank = scores.findIndex((x) => x.id === r.id)
  const diff = r.difficulty ?? 'normal'
  return (
    <>
      <h1>{defense ? 'CORE LOST' : gauntlet ? 'RUN COMPLETE' : 'ROUND OVER'}</h1>
      <div className={`diff-tag ${diff}`}>{DIFFICULTIES[diff].label}</div>
      {gauntlet && (
        <div className="stars" aria-label={`${r.stars} of 3 stars`}>
          {[1, 2, 3].map((i) => (
            <i key={i} className={i <= (r.stars ?? 1) ? 'on' : ''}>★</i>
          ))}
          <small>Finish · Beat par · Tagged ≤ 2×</small>
        </div>
      )}
      {rank === 0 && scores.length > 1 && <div className="badge">New high score!</div>}
      <div className="results">
        <div>
          <label>Final score</label>
          <strong className="big">{r.score.toLocaleString()}</strong>
        </div>
        <div>
          <label>Accuracy</label>
          <strong>{r.accuracy}%</strong>
          <small>{rating(r.accuracy)}</small>
        </div>
        {defense ? (
          <div>
            <label>Waves cleared</label>
            <strong>{r.waves ?? 0}</strong>
          </div>
        ) : gauntlet ? (
          <div>
            <label>Time</label>
            <strong>{formatTime(r.time ?? 0)}</strong>
            <small>par {formatTime(r.par ?? 0)}</small>
          </div>
        ) : null}
        <div>
          <label>Drones tagged</label>
          <strong>
            {r.hits}
            <small> / {r.shots} shots</small>
          </strong>
        </div>
      </div>
      <p className="breakdown">
        {r.points.toLocaleString()} points
        {defense && <> + <b>{(r.waveBonus ?? 0).toLocaleString()} wave bonus</b></>}
        {gauntlet && (
          <>
            {' '}+ <b>{(r.timeBonus ?? 0).toLocaleString()} time bonus</b> + <b>{(r.cleanBonus ?? 0).toLocaleString()} clean bonus</b>
          </>
        )}{' '}
        + <b>{r.bonus.toLocaleString()} accuracy bonus</b> · best combo {r.bestCombo}
        {r.tagged > 0 && ` · tagged ${r.tagged}×`}
      </p>
      <Leaderboard highlight={r.id} limit={5} />
      <ModePicker />
      <DifficultyPicker />
    </>
  )
}

export function Hud() {
  const phase = useGame((s) => s.phase)
  const points = useGame((s) => s.points)
  const timeLeft = useGame((s) => s.timeLeft)
  const shots = useGame((s) => s.shots)
  const hits = useGame((s) => s.hits)
  const combo = useGame((s) => s.combo)
  const hitTick = useGame((s) => s.hitTick)
  const taggedTick = useGame((s) => s.taggedTick)
  const popups = useGame((s) => s.popups)
  const start = useGame((s) => s.start)
  const mode = useGame((s) => s.mode)
  const wave = useGame((s) => s.wave)
  const elapsed = useGame((s) => s.elapsed)
  const accuracy = shots ? Math.round((hits / shots) * 100) : 100
  const mult = multiplierFor(combo)

  const begin = () => {
    unlockAudio()
    start()
    lockPointer()
  }

  return (
    <div className="hud">
      <div className="rotate">
        <strong>Turn your phone sideways</strong>
        <span>Neon Tag plays in landscape.</span>
      </div>

      {phase === 'playing' && (
        <>
          {isTouch && <TouchControls />}
          {taggedTick > 0 && <div key={taggedTick} className="tagged-flash" />}
          <div className="crosshair">
            <span key={hitTick} className={hitTick ? 'hitmarker' : ''} />
          </div>
          <div className="popups">
            {popups.map((p) => (
              <div key={p.id} className={`popup ${p.kind}`}>
                {p.text}
              </div>
            ))}
          </div>
          <div className="stats">
            <div>
              <label>Score</label>
              <strong>{points.toLocaleString()}</strong>
            </div>
            <div className={`combo m${mult}`}>
              <label>Combo</label>
              <strong>x{mult}</strong>
            </div>
            <div className={accuracy < 40 ? 'warn' : ''}>
              <label>Accuracy</label>
              <strong>{accuracy}%</strong>
            </div>
            {mode === 'arena' ? (
              <div className={timeLeft <= 10 ? 'warn' : ''}>
                <label>Time</label>
                <strong>{timeLeft}</strong>
              </div>
            ) : mode === 'gauntlet' ? (
              <div>
                <label>Time</label>
                <strong>{formatTime(elapsed)}</strong>
              </div>
            ) : (
              <div>
                <label>Wave</label>
                <strong>{wave}</strong>
              </div>
            )}
          </div>
          {mode === 'defense' && <DefenseHud />}
          {mode === 'gauntlet' && <GauntletHud />}
          <BossBar solo={mode === 'arena'} />
        </>
      )}

      {phase === 'menu' && (
        <div className="overlay">
          <h1>NEON TAG</h1>
          <ModePicker />
          {mode === 'arena' ? (
            <>
              <p>Tag training drones for 60 seconds. Missed shots break your combo, and accuracy adds a bonus of up to +50%.</p>
              <ul className="legend">
                <li><i className="dot scout" /> Scout 100: shoots light orbs, so dodge them</li>
                <li><i className="dot runner" /> Runner 150: fast, low, hides behind cover</li>
                <li><i className="dot gold" /> Gold 300: rare, leaves after 7 s</li>
              </ul>
            </>
          ) : mode === 'gauntlet' ? (
            <>
              <p>Fight through the maze to the gold exit beacon. Pink-floored rooms lock behind you until every drone inside is tagged. Beat par and avoid getting tagged for stars.</p>
              <ul className="legend">
                <li><i className="dot scout" /> Turret 150: fixed, fires at you on sight</li>
                <li><i className="dot runner" /> Runner 150: patrols back and forth</li>
                <li><i className="dot gold" /> Gold 300: tucked away in side alcoves</li>
                <li><i className="dot shielder" /> Shield: absorbs one hit · Checkpoint: +200 if you weren't tagged since the last</li>
              </ul>
            </>
          ) : (
            <>
              <p>Drones pour in from the gates and drain the core's light. Tag them before they latch on. Between waves, spend energy on upgrades; a new one unlocks after each of the first four waves.</p>
              <ul className="legend">
                <li><i className="dot runner-o" /> Charger 100: flies straight at the core</li>
                <li><i className="dot shielder" /> Shielder 200: bubble pops on the first tag</li>
                <li><i className="dot runner" /> Swarm 50: small, fast, come in fours</li>
                <li><i className="dot scout" /> Scout 150: circles and shoots at you</li>
                <li><i className="dot gold" /> Carrier boss every 5th wave: tag its spinning weak spots</li>
              </ul>
            </>
          )}
          {isTouch ? (
            <ul className="keys">
              <li><kbd>Left thumb</kbd> move</li>
              <li><kbd>Right thumb</kbd> drag to aim</li>
              <li><kbd>FIRE</kbd> hold to fire, drag to aim</li>
            </ul>
          ) : (
            <ul className="keys">
              <li><kbd>W A S D</kbd> move · <kbd>Mouse</kbd> aim</li>
              <li><kbd>Click</kbd> fire · <kbd>Space</kbd> jump · <kbd>Esc</kbd> pause</li>
              {mode === 'defense' && (
                <li><kbd>1–4</kbd> buy upgrades · <kbd>Enter</kbd> next wave · <kbd>Q</kbd> core pulse</li>
              )}
            </ul>
          )}
          <DifficultyPicker />
          <button onClick={begin}>{mode === 'arena' ? 'Enter the arena' : mode === 'gauntlet' ? 'Run the gauntlet' : 'Defend the core'}</button>
          <Leaderboard limit={5} />
        </div>
      )}

      {phase === 'paused' && (
        <div className="overlay">
          <h1>PAUSED</h1>
          <button onClick={lockPointer}>Resume</button>
          <button className="secondary" onClick={begin}>
            Restart
          </button>
        </div>
      )}

      {phase === 'over' && (
        <div className="overlay">
          <Results />
          <button onClick={begin}>Play again</button>
        </div>
      )}
    </div>
  )
}

/** Weak spots left on the current boss. */
function BossBar({ solo }: { solo: boolean }) {
  const boss = useGame((s) => s.boss)
  if (!boss) return null
  return (
    <div className={`boss-bar${solo ? ' solo' : ''}`}>
      <b>{boss.name}</b>
      <span className="pips">
        {Array.from({ length: boss.total }, (_, i) => (
          <i key={i} className={i < boss.left ? 'on' : ''} />
        ))}
      </span>
      <small>{boss.left > 0 ? 'Tag the weak spots' : ''}</small>
    </div>
  )
}
