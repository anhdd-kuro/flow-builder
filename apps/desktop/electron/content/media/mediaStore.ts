import { assert } from '../../../shared/core/assert';
import type { MediaConnection, MediaSecret } from '../../../shared/properties/mediaHosting';
import { bucketStore } from './bucketStore';
import { bunnyStore } from './bunnyStore';
import type { MediaStore, StoreOptions } from './mediaObjects';
import { bunnyStreamStore } from './bunnyStreamStore';

/** The adapter for one saved connection and its keys. */
export function storeFor(connection: MediaConnection, secret: MediaSecret, options: StoreOptions): MediaStore {
  switch (connection.kind) {
    case 'r2':
      assert(secret.kind === 'keyPair', 'R2 signs with a key pair');
      return bucketStore(
        {
          host: 'R2',
          endpoint: `https://${connection.accountId}.r2.cloudflarestorage.com`,
          // R2 takes `auto` for every bucket; its location is chosen at creation.
          region: 'auto',
          bucket: connection.bucket,
          addressing: 'path',
          publicBaseUrl: connection.publicBaseUrl,
        },
        secret,
        options,
      );
    case 's3':
      assert(secret.kind === 'keyPair', 'An S3-compatible host signs with a key pair');
      return bucketStore({ host: 'S3', ...connection }, secret, options);
    case 'bunny':
      assert(secret.kind === 'accessKey', 'Bunny Storage takes its zone password');
      return bunnyStore(connection, secret.accessKey, options.fetch);
    case 'bunnyStream':
      assert(secret.kind === 'accessKey', 'Bunny Stream takes its library API key');
      return bunnyStreamStore(connection, secret.accessKey, options.fetch);
    default: {
      const exhaustive: never = connection;
      return exhaustive;
    }
  }
}
