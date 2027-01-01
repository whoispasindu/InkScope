import { crc32 } from 'node:zlib'

/** A ZIP file like the one from Overleaf, without compression. `files` has the text of each file by its name. */
export function makeZip(files) {
  const [parts, list] = [[], []]
  let place = 0
  for (const [name, text] of Object.entries(files)) {
    const [path, data] = [Buffer.from(name), Buffer.from(text)]
    const about = Buffer.alloc(26)
    about.writeUInt16LE(20, 0)
    about.writeUInt16LE(0x800, 2) // The name is UTF-8.
    about.writeUInt16LE(0x21, 8) // 1 January 1980
    about.writeUInt32LE(crc32(data), 10)
    about.writeUInt32LE(data.length, 14)
    about.writeUInt32LE(data.length, 18)
    about.writeUInt16LE(path.length, 22)
    const where = Buffer.alloc(14)
    where.writeUInt32LE(place, 10)
    const entry = Buffer.concat([Buffer.from('PK\x03\x04'), about, path, data])
    parts.push(entry)
    list.push(Buffer.from('PK\x01\x02\x14\x00'), about, where, path)
    place += entry.length
  }
  const index = Buffer.concat(list)
  const end = Buffer.alloc(22)
  end.write('PK\x05\x06')
  end.writeUInt16LE(parts.length, 8)
  end.writeUInt16LE(parts.length, 10)
  end.writeUInt32LE(index.length, 12)
  end.writeUInt32LE(place, 16)
  return Buffer.concat([...parts, index, end])
}
