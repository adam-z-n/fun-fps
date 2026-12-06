import { useGame } from '../store'
import { isTouch } from '../input'
import { GATE_NAMES, SHOP, repairCost } from './config'

/** In-round Core Defense HUD: core charge, energy, wave banner, pulse, and the build-phase shop. */
export function DefenseHud() {
  const core = useGame((s) => s.coreHealth)
  const energy = useGame((s) => s.energy)
  const wave = useGame((s) => s.wave)
  const waveState = useGame((s) => s.waveState)
  const gates = useGame((s) => s.waveGates)
  const bossWave = useGame((s) => s.bossWave)
  const countdown = useGame((s) => s.countdown)
  const pulseReady = useGame((s) => s.pulseReady)
  const overchargePending = useGame((s) => s.overchargePending)
  const repairs = useGame((s) => s.repairsBought)
  const cleared = useGame((s) => s.wavesCleared)
  const deployables = useGame((s) => s.deployables)
  const buy = useGame((s) => s.buy)
  const patch = useGame((s) => s.patchDefense)
  const firePulse = useGame((s) => s.firePulse)

  const owned = (k: string) => deployables.filter((d) => d.kind === k).length
  const coreClass = core > 60 ? 'ok' : core > 30 ? 'low' : 'crit'

  return (
    <>
      <div className="core-bar">
        <label>Core</label>
        <span className={`meter ${coreClass}`}>
          <span style={{ width: `${core}%` }} />
        </span>
        <strong className={coreClass}>{core}%</strong>
        <span className="energy">
          <label>Energy</label>
          <strong>{energy.toLocaleString()}</strong>
        </span>
        {waveState === 'active' && (
          <span className={`pulse-state ${pulseReady ? 'ready' : ''}`}>{pulseReady ? `Pulse ready${isTouch ? '' : ' [Q]'}` : 'Pulse used'}</span>
        )}
      </div>

      {waveState === 'incoming' && (
        <div className={`banner${bossWave ? ' boss' : ''}`}>
          {bossWave && <strong>BOSS WAVE</strong>}
          <span>
            <b>Wave {wave}</b> in {countdown}
          </span>
          <small>from {gates.map((g) => GATE_NAMES[g]).join(' & ')}</small>
        </div>
      )}

      {waveState === 'build' && (
        <div className="shop">
          <div className="shop-head">
            <b>Build phase</b>
            <span>Next wave in {countdown}s</span>
            <span>
              <button className="ready" onClick={() => patch({ skipBuild: true })}>
                Ready{isTouch ? '' : ' [Enter]'}
              </button>
            </span>
          </div>
          <div className="items">
            {SHOP.map((item) => {
              if (item.unlock > cleared + 1) return null
              if (item.unlock > cleared)
                return (
                  <div key={item.id} className="item locked">
                    <b>{item.name}</b>
                    <small>{item.desc}</small>
                    <span className="cost">Unlocks after wave {item.unlock}</span>
                  </div>
                )
              const cost = item.id === 'repair' ? repairCost(repairs) : item.cost
              const maxed =
                ((item.id === 'barrier' || item.id === 'pylon') && owned(item.id) >= 2) ||
                (item.id === 'overcharge' && overchargePending) ||
                (item.id === 'repair' && core >= 100)
              return (
                <button key={item.id} className={`item${item.unlock === cleared ? ' new' : ''}`} disabled={energy < cost || maxed} onClick={() => buy(item.id)}>
                  {!isTouch && <kbd>{item.key}</kbd>}
                  <b>
                    {item.name}
                    {item.unlock === cleared && <em>NEW</em>}
                  </b>
                  <small>{item.desc}</small>
                  <span className="cost">{maxed ? 'Maxed' : `${cost} energy`}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {isTouch && waveState === 'active' && (
        <button className="tbtn pulse" disabled={!pulseReady} onClick={firePulse}>
          PULSE
        </button>
      )}
    </>
  )
}
