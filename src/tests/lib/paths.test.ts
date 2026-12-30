import { describe, it, expect } from 'vitest'
import {
  THIS_PC, basename, cleanTypedPath, crumbs, dirname, extname, isInRecycleBin, isInside, isRecycleBin, isRoot, join, parentOf,
} from '../../shared/paths'

const BIN = 'C:\\$Recycle.Bin\\S-1-5-21-1'

describe('paths', () => {
  it('splits Windows paths', () => {
    expect(basename('C:\\Users\\Linh\\a.txt')).toBe('a.txt')
    expect(basename('C:\\Users\\a.txt', '.txt')).toBe('a')
    expect(basename('C:\\')).toBe('C:')
    expect(extname('C:\\my.dir\\file')).toBe('')
    expect(dirname('C:\\Users')).toBe('C:\\')
    expect(dirname('C:\\Users\\Linh')).toBe('C:\\Users')
    expect(dirname('\\\\nas\\media\\film')).toBe('\\\\nas\\media')
  })

  it('splits POSIX paths, keeping a backslash in a name', () => {
    expect(basename('/Users/l/a\\b.txt')).toBe('a\\b.txt')
    expect(dirname('/Users')).toBe('/')
    expect(dirname('/Users/l')).toBe('/Users')
    expect(extname('/Users/l/.zshrc')).toBe('')
    expect(extname('a.tar.gz')).toBe('.gz')
  })

  it('joins with the folder\'s own separator', () => {
    expect(join('C:\\', 'a')).toBe('C:\\a')
    expect(join('C:\\x', 'a')).toBe('C:\\x\\a')
    expect(join('\\\\nas\\media', 'a')).toBe('\\\\nas\\media\\a')
    expect(join('/', 'a')).toBe('/a')
    expect(join('/x', 'a')).toBe('/x/a')
  })

  it('goes up to This PC from a drive, and stops there', () => {
    expect(parentOf('C:\\Users')).toBe('C:\\')
    expect(parentOf('C:\\')).toBe(THIS_PC)
    expect(parentOf('\\\\nas\\media')).toBe(THIS_PC)
    expect(parentOf(BIN)).toBe(THIS_PC)
    expect(parentOf(THIS_PC)).toBe(THIS_PC)
    expect(parentOf('/Users')).toBe('/')
    expect(parentOf('/')).toBe('/')
  })

  it('knows a whole drive from a folder', () => {
    for (const p of ['C:\\', 'C:', 'c:/', '\\\\nas\\media', '/']) expect(isRoot(p)).toBe(true)
    for (const p of ['C:\\a', '\\\\nas\\media\\a', '/a', THIS_PC]) expect(isRoot(p)).toBe(false)
  })

  it('builds the path bar\'s steps', () => {
    expect(crumbs('C:\\Users\\Linh')).toEqual([
      { label: 'This PC', path: THIS_PC },
      { label: 'C:', path: 'C:\\' },
      { label: 'Users', path: 'C:\\Users' },
      { label: 'Linh', path: 'C:\\Users\\Linh' },
    ])
    expect(crumbs('/Users/l')).toEqual([{ label: 'Users', path: '/Users' }, { label: 'l', path: '/Users/l' }])
    expect(crumbs('/')).toEqual([{ label: '/', path: '/' }])
  })

  it('tells inside from a name that only starts the same', () => {
    expect(isInside('E:\\photos', 'E:\\')).toBe(true)
    expect(isInside('c:\\users\\l', 'C:\\Users')).toBe(true)
    expect(isInside('C:\\Users2', 'C:\\Users')).toBe(false)
    expect(isInside('/Volumes/USB2', '/Volumes/USB')).toBe(false)
  })

  it('recognises the Recycle Bin and its items', () => {
    expect(isRecycleBin(BIN)).toBe(true)
    expect(isInRecycleBin(BIN)).toBe(false)
    expect(isInRecycleBin(`${BIN}\\$RABC123.txt`)).toBe(true)
  })

  it('cleans typed Windows paths and leaves POSIX ones alone', () => {
    expect(cleanTypedPath('c:')).toBe('C:\\')
    expect(cleanTypedPath('"C:\\Program Files\\"')).toBe('C:\\Program Files')
    expect(cleanTypedPath('d:/a/b/')).toBe('D:\\a\\b')
    expect(cleanTypedPath('//nas/media')).toBe('\\\\nas\\media')
    expect(cleanTypedPath('/Users/l ')).toBe('/Users/l ')
  })
})
