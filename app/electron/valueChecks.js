/** Small checks for the values that a screen sends. Each one returns a clean copy, or refuses the whole request. */

export const fail = (what) => {
  throw new Error(`This request is not allowed: ${what}.`)
}
export const matches = (pattern) => (value, name) => (typeof value === 'string' && pattern.test(value) ? value : fail(name))
export const text = (most) => (value, name) => (typeof value === 'string' && value.length <= most ? value : fail(name))
/** One name, never a way to another folder. The engine checks every other rule for names of files. */
export const fileName = (most) => (value, name) => (/[/\\\p{Cc}]/u.test(text(most)(value, name)) ? fail(name) : value)
export const whole = (least, most) => (value, name) => (Number.isInteger(value) && value >= least && value <= most ? value : fail(name))
export const oneOf = (...allowed) => (value, name) => (allowed.includes(value) ? value : fail(name))
export const yesOrNo = oneOf(true, false)
export const orNull = (check) => (value, name) => (value === null ? null : check(value, name))
export const number = (least, most) => (value, name) => (typeof value === 'number' && value >= least && value <= most ? value : fail(name))
export const optional = (check) => Object.assign((value, name) => check(value, name), { optional: true })
export const list = (check, most, least = 0) => (value, name) =>
  Array.isArray(value) && value.length >= least && value.length <= most ? value.map((item) => check(item, name)) : fail(name)

/** An object with exactly these parts. The result is a new object, so nothing else can travel with it. */
export const object = (parts) => {
  const check = (value, name) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(name)
    for (const key of Object.keys(value)) if (!Object.hasOwn(parts, key)) fail(`${name} has the unknown part “${key.slice(0, 40)}”`)
    const checked = {}
    for (const [key, checkPart] of Object.entries(parts)) {
      if (value[key] !== undefined) checked[key] = checkPart(value[key], key)
      else if (!checkPart.optional) fail(`${name} needs “${key}”`)
    }
    return checked
  }
  return Object.assign(check, { parts })
}

/** An object with any number of names, all checked in the same way. */
export const namedBy = (checkKey, checkValue, most) => (value, name) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length > most) fail(name)
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [checkKey(key, name), checkValue(item, name)]))
}

/** The same object, but every part may be left out, also inside its parts. */
export const partly = (check) => (check.parts ? object(Object.fromEntries(Object.entries(check.parts).map(([key, part]) => [key, optional(partly(part))]))) : check)
