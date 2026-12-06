import { formatTime, type Result } from './scores'
import type { Mode } from './modes'

/** High-score table. Accuracy is shown as a bar so careful play stands out next to raw score. */
export function ScoreTable({
  scores,
  highlight,
  limit = 10,
  mode = 'arena',
}: {
  scores: Result[]
  highlight?: number
  limit?: number
  mode?: Mode
}) {
  if (!scores.length) return null
  return (
    <table className="scores">
      <thead>
        <tr>
          <th>#</th>
          <th>Score</th>
          <th>Accuracy</th>
          {mode === 'defense' && <th>Wave</th>}
          {mode === 'gauntlet' && <th>Time</th>}
          {mode === 'gauntlet' && <th>Stars</th>}
          <th>Tags</th>
          <th className="hide-sm">Combo</th>
          <th className="hide-sm">Date</th>
        </tr>
      </thead>
      <tbody>
        {scores.slice(0, limit).map((r, i) => (
          <tr key={r.id} className={r.id === highlight ? 'me' : ''}>
            <td>{i + 1}</td>
            <td className="num">{r.score.toLocaleString()}</td>
            <td>
              <span className={`acc ${r.accuracy >= 80 ? 'top' : r.accuracy >= 60 ? 'good' : ''}`}>
                <span className="bar" style={{ width: `${r.accuracy}%` }} />
                <span className="pct">{r.accuracy}%</span>
              </span>
            </td>
            {mode === 'defense' && <td className="num">{r.waves ?? 0}</td>}
            {mode === 'gauntlet' && <td className="num">{formatTime(r.time ?? 0)}</td>}
            {mode === 'gauntlet' && <td className="stars-cell">{'★'.repeat(r.stars ?? 1)}</td>}
            <td className="num">
              {r.hits}/{r.shots}
            </td>
            <td className="num hide-sm">{r.bestCombo}</td>
            <td className="hide-sm">{r.date}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
