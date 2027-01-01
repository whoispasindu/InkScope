import { app, dialog } from 'electron'

/** Milliseconds for the page to save the last words of the paper */
const PATIENCE = 8000
/** What the page can answer, and what the user must know before the window closes */
const OUTCOMES = {
  saved: null,
  kept: {
    message: 'Some text of your paper is only kept as a copy.',
    detail: 'A file could not be saved, or another program changed it too. Your text is in the folder “paper/kept” of your project.',
  },
  lost: { message: 'The last changes in your paper are not saved.', detail: 'If you close InkScope now, they are lost.' },
}

/** Lets the page save what the user typed a moment ago, before its window closes. */
export class Closing {
  #answers = new Map()
  #quitting = false

  constructor() {
    app.on('before-quit', () => (this.#quitting = true))
  }

  watch(window) {
    const contents = window.webContents
    let state = 'open'
    window.on('close', async (event) => {
      if (state === 'ready' || contents.isLoading() || contents.isCrashed()) return
      event.preventDefault()
      if (state === 'asking') return
      state = 'asking'
      const warning = OUTCOMES[await this.#ask(contents)]
      const stays = warning && !window.isDestroyed() && (await dialog.showMessageBox(window, { type: 'warning', title: 'InkScope', ...warning, buttons: ['Stay', 'Close InkScope'], defaultId: 0, cancelId: 0, noLink: true })).response === 0
      if (stays) this.#quitting = false
      state = stays ? 'open' : 'ready'
      if (stays || window.isDestroyed()) return
      if (this.#quitting) app.quit() // The window stopped it before.
      else window.close()
    })
  }

  /** The page says how it went. */
  answer(contents, outcome) {
    if (!Object.hasOwn(OUTCOMES, outcome)) throw new Error('This answer is not known.')
    this.#answers.get(contents.id)?.(outcome)
  }

  async #ask(contents) {
    const { id } = contents
    const answer = new Promise((done) => {
      this.#answers.set(id, done)
      setTimeout(done, PATIENCE, 'lost')
    })
    contents.send('app:leaving')
    return answer.finally(() => this.#answers.delete(id))
  }
}
