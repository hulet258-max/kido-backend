import assert from 'node:assert/strict';
import test from 'node:test';
import { parseProbeOutput } from '../src/services/hlsService';

test('probe output prefers a real video stream over cover art', () => {
  const probe = parseProbeOutput(JSON.stringify({
    streams: [
      { codec_type: 'video', width: 640, height: 640, disposition: { attached_pic: 1 } },
      { codec_type: 'video', width: 1920, height: 1080, duration: '12.5' },
      { codec_type: 'audio' },
    ],
    format: { duration: '12.48' },
  }));
  assert.equal(probe.orientation, 'horizontal');
  assert.equal(probe.durationSeconds, 12);
  assert.equal(probe.hasAudio, true);
  assert.equal(probe.hasVideo, true);
});

test('probe output reports vertical video and missing audio', () => {
  const probe = parseProbeOutput(JSON.stringify({
    streams: [{ codec_type: 'video', width: 720, height: 1280, duration: '8.2' }],
    format: {},
  }));
  assert.equal(probe.orientation, 'vertical');
  assert.equal(probe.durationSeconds, 8);
  assert.equal(probe.hasAudio, false);
  assert.equal(probe.hasVideo, true);
});

test('probe output rejects files with no video track', () => {
  assert.throws(
    () => parseProbeOutput(JSON.stringify({
      streams: [{ codec_type: 'audio', duration: '30' }],
      format: { duration: '30' },
    })),
    /no video track/,
  );
  const audioOnly = parseProbeOutput(JSON.stringify({
    streams: [{ codec_type: 'audio', duration: '30' }],
    format: { duration: '30' },
  }), { requireVideo: false });
  assert.equal(audioOnly.hasVideo, false);
  assert.equal(audioOnly.hasAudio, true);
});
