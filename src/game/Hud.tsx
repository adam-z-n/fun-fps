import { lockPointer, useGame } from './store'
import { isTouch } from './input'
import { unlockAudio } from './audio'
import { TouchControls } from './TouchControls'

export function Hud() {
  const { phase, score, timeLeft, shots, hits, hitTick, start } = useGame()
  const accuracy = shots ? Math.round((hits / shots) * 100) : 0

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
          <div className="crosshair">
            <span key={hitTick} className={hitTick ? 'hitmarker' : ''} />
          </div>
          <div className="stats">
            <div>
              <label>Tags</label>
              <strong>{hits}</strong>
            </div>
            <div>
              <label>Score</label>
              <strong>{score}</strong>
            </div>
            <div className={timeLeft <= 10 ? 'warn' : ''}>
              <label>Time</label>
              <strong>{timeLeft}</strong>
            </div>
          </div>
        </>
      )}

      {phase === 'menu' && (
        <div className="overlay">
          <h1>NEON TAG</h1>
          <p>Tag as many training drones as you can in 60 seconds.</p>
          {isTouch ? (
            <ul>
              <li><kbd>Left thumb</kbd> move</li>
              <li><kbd>Right thumb</kbd> drag to aim</li>
              <li><kbd>FIRE</kbd> hold to fire, drag to aim</li>
            </ul>
          ) : (
            <ul>
              <li><kbd>W A S D</kbd> move</li>
              <li><kbd>Mouse</kbd> aim</li>
              <li><kbd>Click</kbd> fire (hold for rapid)</li>
              <li><kbd>Space</kbd> jump</li>
              <li><kbd>Esc</kbd> pause</li>
            </ul>
          )}
          <button onClick={begin}>Enter the arena</button>
        </div>
      )}

      {phase === 'paused' && (
        <div className="overlay">
          <h1>PAUSED</h1>
          <button onClick={lockPointer}>Resume</button>
        </div>
      )}

      {phase === 'over' && (
        <div className="overlay">
          <h1>ROUND OVER</h1>
          <div className="results">
            <div><label>Score</label><strong>{score}</strong></div>
            <div><label>Drones tagged</label><strong>{hits}</strong></div>
            <div><label>Accuracy</label><strong>{accuracy}%</strong></div>
          </div>
          <button onClick={begin}>Play again</button>
        </div>
      )}
    </div>
  )
}
