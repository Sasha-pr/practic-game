import { LEVELS } from './levels'
import { Match3Board } from './match3'
import { PlatformerWorld } from './platformer'
import { Snowfield } from './snow'
import type { InputState, ScreenId } from './types'

const VIEW_W = 960
const VIEW_H = 540

export class Game {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private overlay: HTMLElement
  private panelTitle: HTMLElement
  private panelText: HTMLElement
  private btnPrimary: HTMLButtonElement
  private hud: HTMLElement
  private hudLevel: HTMLElement
  private hudScore: HTMLElement
  private hudGoal: HTMLElement
  private touchControls: HTMLElement

  private snow = new Snowfield(80)
  private world: PlatformerWorld | null = null
  private match: Match3Board | null = null
  private screen: ScreenId = 'start'
  private levelIndex = 0
  private score = 0
  private pendingChestId: string | null = null
  private input: InputState = { left: false, right: false, jump: false, jumpPressed: false }
  private keys = new Set<string>()
  private lastTs = 0
  private running = false

  constructor() {
    this.canvas = document.querySelector('#game')!
    this.ctx = this.canvas.getContext('2d')!
    this.overlay = document.querySelector('#overlay')!
    this.panelTitle = document.querySelector('#panel-title')!
    this.panelText = document.querySelector('#panel-text')!
    this.btnPrimary = document.querySelector('#btn-primary')!
    this.hud = document.querySelector('#hud')!
    this.hudLevel = document.querySelector('#hud-level')!
    this.hudScore = document.querySelector('#hud-score')!
    this.hudGoal = document.querySelector('#hud-goal')!
    this.touchControls = document.querySelector('#touch-controls')!

    this.snow.resize(VIEW_W, VIEW_H)
    this.bindUi()
    this.bindInput()
    this.showScreen('start')
    this.drawFrame(0)
  }

  start() {
    if (this.running) return
    this.running = true
    this.lastTs = performance.now()
    requestAnimationFrame(this.frame)
  }

  private bindUi() {
    this.btnPrimary.addEventListener('click', () => this.onPrimary())

    for (const btn of this.touchControls.querySelectorAll<HTMLButtonElement>('button')) {
      const dir = btn.dataset.dir
      const set = (pressed: boolean) => {
        if (dir === 'left') this.input.left = pressed
        if (dir === 'right') this.input.right = pressed
        if (dir === 'jump') {
          if (pressed && !this.input.jump) this.input.jumpPressed = true
          this.input.jump = pressed
        }
      }
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        btn.setPointerCapture(e.pointerId)
        set(true)
      })
      btn.addEventListener('pointerup', () => set(false))
      btn.addEventListener('pointercancel', () => set(false))
      btn.addEventListener('lostpointercapture', () => set(false))
    }
  }

  private bindInput() {
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase()
      if (['arrowleft', 'arrowright', 'arrowup', ' ', 'a', 'd', 'w'].includes(key)) {
        e.preventDefault()
      }
      if (this.keys.has(key)) return
      this.keys.add(key)
      this.syncKeys(key, true)
    })
    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase()
      this.keys.delete(key)
      this.syncKeys(key, false)
    })

    this.canvas.addEventListener('pointerdown', (e) => this.onPointer(e))
  }

  private syncKeys(key: string, pressed: boolean) {
    if (key === 'arrowleft' || key === 'a') this.input.left = pressed
    if (key === 'arrowright' || key === 'd') this.input.right = pressed
    if (key === 'arrowup' || key === 'w' || key === ' ') {
      if (pressed && !this.input.jump) this.input.jumpPressed = true
      this.input.jump = pressed
    }
    if (pressed && (key === 'enter' || key === 'e') && this.screen === 'play') {
      this.tryOpenChest()
    }
  }

  private canvasPoint(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * VIEW_W
    const y = ((e.clientY - rect.top) / rect.height) * VIEW_H
    return { x, y }
  }

  private onPointer(e: PointerEvent) {
    if (this.screen === 'match3' && this.match) {
      const { x, y } = this.canvasPoint(e)
      const cell = this.match.hitTest(x, y)
      if (cell) {
        void this.match.trySelect(cell.r, cell.c, (n) => this.addScore(n)).then((result) => {
          if (result === 'done') this.onMatchWon()
          else if (result === 'lost') this.onMatchLost()
        })
      }
      return
    }

    if (this.screen === 'play') {
      this.tryOpenChest()
    }
  }

  private onPrimary() {
    if (this.screen === 'start' || this.screen === 'lose' || this.screen === 'win') {
      this.beginGame()
      return
    }
    if (this.screen === 'levelComplete') {
      this.levelIndex += 1
      if (this.levelIndex >= LEVELS.length) {
        this.showScreen('win')
      } else {
        this.beginLevel()
      }
    }
  }

  private beginGame() {
    this.levelIndex = 0
    this.score = 0
    this.beginLevel()
  }

  private beginLevel() {
    const level = LEVELS[this.levelIndex]
    this.world = new PlatformerWorld(level)
    this.world.setView(VIEW_W, VIEW_H)
    this.match = null
    this.pendingChestId = null
    this.showScreen('play')
    this.updateHud()
    this.start()
  }

  private tryOpenChest() {
    if (!this.world || this.screen !== 'play') return
    const chest = this.world.touchingChest()
    if (!chest) return
    this.pendingChestId = chest.id
    const level = LEVELS[this.levelIndex]
    this.match = new Match3Board(level.matchGoal, level.matchMoves)
    this.showScreen('match3')
  }

  private onMatchWon() {
    if (!this.world || !this.pendingChestId) return
    const chest = this.world.checkpoints.find((c) => c.id === this.pendingChestId)
    if (chest) chest.opened = true
    this.addScore(100)
    this.pendingChestId = null
    this.match = null
    this.showScreen('play')
    this.updateHud()
  }

  private onMatchLost() {
    this.showScreen('lose')
  }

  private addScore(n: number) {
    this.score += n
    this.updateHud()
  }

  private showScreen(id: ScreenId) {
    this.screen = id
    const showOverlay = id !== 'play' && id !== 'match3'
    this.overlay.classList.toggle('hidden', !showOverlay)
    this.hud.classList.toggle('hidden', id === 'start')
    this.touchControls.classList.toggle('hidden', id !== 'play')
    this.touchControls.setAttribute('aria-hidden', id !== 'play' ? 'true' : 'false')

    if (id === 'start') {
      this.panelTitle.textContent = 'Новогодний квест'
      this.panelText.textContent =
        'Пробегите короткие уровни, откройте сундуки в мини-игре «три в ряд» и доберитесь до ёлки.'
      this.btnPrimary.textContent = 'Начать'
    } else if (id === 'levelComplete') {
      this.panelTitle.textContent = `Уровень ${this.levelIndex + 1} пройден`
      this.panelText.textContent = `Очки: ${this.score}. Готовы к следующему отрезку пути?`
      this.btnPrimary.textContent =
        this.levelIndex + 1 >= LEVELS.length ? 'К финалу' : 'Дальше'
    } else if (id === 'win') {
      this.panelTitle.textContent = 'С Новым годом!'
      this.panelText.textContent = `Вы добрались до ёлки. Итоговый счёт: ${this.score}.`
      this.btnPrimary.textContent = 'Играть снова'
    } else if (id === 'lose') {
      this.panelTitle.textContent = 'Ходы закончились'
      this.panelText.textContent =
        'Не удалось открыть сундук. Попробуйте ещё раз с начала приключения.'
      this.btnPrimary.textContent = 'Заново'
    }
  }

  private updateHud() {
    this.hudLevel.textContent = String(this.levelIndex + 1)
    this.hudScore.textContent = String(this.score)
    if (this.screen === 'match3' && this.match) {
      this.hudGoal.textContent = `${this.match.matchesDone}/${this.match.goal}`
    } else if (this.world) {
      this.hudGoal.textContent = this.world.allChestsOpened() ? 'ёлка' : 'сундук'
    }
  }

  private frame = (ts: number) => {
    if (!this.running) return
    const dt = Math.min(0.033, (ts - this.lastTs) / 1000)
    this.lastTs = ts
    this.update(dt)
    this.drawFrame(ts)
    this.input.jumpPressed = false
    requestAnimationFrame(this.frame)
  }

  private update(dt: number) {
    this.snow.update(dt)
    if (this.screen === 'play' && this.world) {
      this.world.update(dt, this.input)
      if (this.world.finished) {
        this.showScreen('levelComplete')
      }
      this.updateHud()
    }
    if (this.screen === 'match3' && this.match) {
      this.match.update(dt)
      this.updateHud()
    }
  }

  private drawFrame(_ts: number) {
    const ctx = this.ctx
    ctx.clearRect(0, 0, VIEW_W, VIEW_H)

    if (this.screen === 'start' || this.screen === 'win' || this.screen === 'lose') {
      this.drawMenuBackdrop(ctx)
      this.snow.draw(ctx, 0)
      return
    }

    if (this.world) {
      this.world.draw(ctx)
      this.snow.draw(ctx, this.world.cameraX)
    }

    if (this.screen === 'match3' && this.match) {
      ctx.fillStyle = 'rgba(4, 12, 24, 0.45)'
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)
      this.match.draw(ctx, VIEW_W, VIEW_H)
      this.snow.draw(ctx, 0)
    }

    if (this.screen === 'levelComplete') {
      this.snow.draw(ctx, this.world?.cameraX ?? 0)
    }
  }

  private drawMenuBackdrop(ctx: CanvasRenderingContext2D) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H)
    g.addColorStop(0, '#16345a')
    g.addColorStop(1, '#071426')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, VIEW_W, VIEW_H)

    ctx.fillStyle = '#f5f0d8'
    ctx.beginPath()
    ctx.arc(780, 90, 36, 0, Math.PI * 2)
    ctx.fill()

    // decorative tree
    ctx.save()
    ctx.translate(170, 430)
    ctx.fillStyle = '#1a4d38'
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(0, -140 + i * 28)
      ctx.lineTo(55 - i * 6, -40 + i * 24)
      ctx.lineTo(-55 + i * 6, -40 + i * 24)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = '#6b4226'
    ctx.fillRect(-8, 0, 16, 40)
    const balls: Array<[string, number, number]> = [
      ['#c43b3b', -18, -70],
      ['#f0c75e', 16, -95],
      ['#4d8fd6', 8, -50],
      ['#c43b3b', -8, -110],
    ]
    for (const [color, x, y] of balls) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, y, 7, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}
