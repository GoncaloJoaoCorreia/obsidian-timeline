import { Plugin } from 'obsidian'
import { TimelinePostProcessor } from './postprocess.ts'

export default class TimelinePlugin extends Plugin {
  private processor = new TimelinePostProcessor()

  onload(): void {
    this.registerMarkdownPostProcessor((el, ctx) => this.processor.handle(el, ctx))
  }
}
