export type MessageParams = Readonly<Record<string, string | number>>;

export interface MessageRef<K extends string = string> {
  readonly key: K;
  readonly params?: MessageParams;
}
