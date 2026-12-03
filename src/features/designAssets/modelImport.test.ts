import { describe, expect, it } from 'vitest'
import {
  ModelImportError,
  classifyModelFiles,
  prepareModelFile,
} from './modelImport'

const file = (name: string, content = 'x', type = ''): File =>
  new File([content], name, { type })

describe('classifyModelFiles', () => {
  it('tach glb / obj / mtl / texture khong phan biet hoa thuong', () => {
    const set = classifyModelFiles([
      file('Hang-da.GLB'),
      file('hang-da.obj'),
      file('hang-da.mtl'),
      file('da.PNG'),
      file('go.jpg'),
      file('model.fbx'),
    ])

    expect(set.glb?.name).toBe('Hang-da.GLB')
    expect(set.obj?.name).toBe('hang-da.obj')
    expect(set.mtl?.name).toBe('hang-da.mtl')
    expect(set.textures.map((t) => t.name)).toEqual(['da.PNG', 'go.jpg'])
    expect(set.ignored).toEqual(['model.fbx'])
  })

  it('nhan anh theo content type duoi duoi khac thuong (vd .tga)', () => {
    const set = classifyModelFiles([file('da.tga'), file('anh.webp', 'x', 'image/webp')])

    expect(set.textures.map((t) => t.name)).toEqual(['da.tga', 'anh.webp'])
    expect(set.obj).toBeNull()
  })
})

describe('prepareModelFile', () => {
  it('bao loi khi chua chon file model nao', async () => {
    const act = prepareModelFile([file('readme.txt')])

    await expect(act).rejects.toBeInstanceOf(ModelImportError)
    await expect(act).rejects.toMatchObject({ code: 'MODEL_FILE_MISSING' })
  })

  it('tra lai nguyen file .glb khi da dung dinh dang', async () => {
    const glb = file('catalog.glb')

    const prepared = await prepareModelFile([glb])

    expect(prepared.file).toBe(glb)
    expect(prepared.convertedFromObj).toBe(false)
    expect(prepared.warnings).toEqual([])
  })
})
