import { MissingItem } from '@/components/state-view';
import { Chip } from '@/components/chip';
import { Facts, type Fact } from '@/components/evidence/facts';
import { MessageThread } from '@/components/evidence/message-thread';
import { VoicePlayer } from '@/components/evidence/voice-player';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { aspectOf, mediaOf, type Media } from '@/lib/media';
import { useTimeline } from '@/lib/store';
import { CLOCK_EXPLAINED, clockSeconds, describePlace, messageContext } from '@/lib/evidence';
import { SOURCES } from '@/lib/sources';
import { shortDate } from '@/lib/timeline';
import { localClock, type EngineConfig, type Observation } from '@lifecache/engine';
import { FlaskConicalIcon, TriangleAlertIcon } from 'lucide-react-native';
import * as React from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const minutes = (ms: number) => Math.max(1, Math.round(ms / 60_000));

/** Horizontal padding of the sheet's content. */
const GUTTER = 20;

// Plain styles with explicit sizes: inside a native form sheet, NativeWind classes and
// percentage widths don't constrain React Native's Image, so it would render at full size.
const styles = StyleSheet.create({
  photo: { marginTop: 20, borderRadius: 16 },
  screenshot: { alignSelf: 'center', width: 200, borderRadius: 16 },
});

/** Width available to content in the sheet (capped so tablets don't get a giant photo). */
function useContentWidth() {
  const { width } = useWindowDimensions();
  return Math.min(width, 600) - GUTTER * 2;
}

function Photo({ source, aspect }: { source: Media; aspect: number }) {
  const width = useContentWidth();
  return (
    <Image
      source={source}
      resizeMode="cover"
      style={[styles.photo, { width, height: Math.round(width * Math.min(aspect, 1.4)) }]}
      accessibilityLabel="The photo"
    />
  );
}

/** Title shown at the top of the sheet for each kind of record. */
function titleOf(o: Observation): string {
  switch (o.source) {
    case 'photo':
      return o.time.clock === 'received' ? `Photo from ${o.meta.sender ?? 'a chat'}` : 'Photo';
    case 'screenshot':
      return 'Screenshot';
    case 'voice':
      return 'Voice note';
    case 'message':
      return o.meta.outgoing ? `Message to ${o.meta.chat}` : `Message from ${o.meta.sender}`;
    case 'calendar':
      return String(o.text ?? 'Calendar entry');
    case 'document':
      return String(o.meta.title ?? o.meta.fileName ?? 'Document');
    case 'usage':
      return String(o.meta.app ?? 'App session');
    case 'notification':
      return `${o.meta.app ?? 'App'} notification`;
    case 'location':
      return 'Location reading';
  }
}

function factsOf(o: Observation, config: EngineConfig): Fact[] {
  const tz = config.utcOffsetMinutes;
  const when = `${clockSeconds(o.time.at, tz)} · ${shortDate(o.time.at, tz)}`;
  const how = { label: 'How known', value: CLOCK_EXPLAINED[o.time.clock] };
  const file = o.meta.fileName ? [{ label: 'File', value: String(o.meta.fileName) }] : [];
  switch (o.source) {
    case 'photo':
      return [
        { label: o.time.clock === 'received' ? 'Arrived' : 'Taken', value: when },
        how,
        {
          label: 'Place',
          value: o.geo ? describePlace(o.geo, config.places) : 'No location stored in the photo',
        },
        ...file,
      ];
    case 'calendar':
      return [
        {
          label: 'Planned',
          value: `${localClock(o.time.at, tz)} – ${localClock(o.time.end ?? o.time.at, tz)} · ${shortDate(o.time.at, tz)}`,
        },
        { label: 'Location', value: String(o.meta.location || 'None given') },
        how,
      ];
    case 'usage':
      return [
        { label: 'Opened', value: when },
        {
          label: 'For',
          value: `${minutes((o.time.end ?? o.time.at) - o.time.at)} min (until ${localClock(o.time.end ?? o.time.at, tz)})`,
        },
        how,
      ];
    case 'document':
      return [{ label: 'Last edited', value: when }, how, ...file];
    case 'notification':
      return [
        { label: 'Arrived', value: when },
        { label: 'App', value: String(o.meta.app) },
        ...(o.meta.title ? [{ label: 'From', value: String(o.meta.title) }] : []),
        how,
      ];
    case 'message':
      return [
        { label: 'Sent', value: when },
        { label: 'Chat', value: String(o.meta.chat) },
        { label: 'From', value: o.meta.outgoing ? 'You' : String(o.meta.sender) },
        ...(o.meta.attachment ? [{ label: 'Attachment', value: String(o.meta.attachment) }] : []),
        how,
      ];
    case 'location':
      return [
        { label: 'Recorded', value: when },
        { label: 'Position', value: o.geo ? describePlace(o.geo, config.places) : 'Unknown' },
        { label: 'Accuracy', value: o.geo?.accuracyM ? `± ${o.geo.accuracyM} m` : 'Unknown' },
      ];
    default:
      return [{ label: o.source === 'voice' ? 'Recorded' : 'Taken', value: when }, how, ...file];
  }
}

/** The record itself: the picture, the recording, the conversation. */
function Body({ o, all, tz }: { o: Observation; all: Observation[]; tz: number }) {
  const media = mediaOf(o);
  switch (o.source) {
    case 'photo':
      return media ? <Photo source={media} aspect={aspectOf(o, 3 / 4)} /> : null;
    case 'screenshot':
      return (
        <View className="mt-5 gap-4">
          {media ? (
            <Image
              source={media}
              resizeMode="cover"
              style={[styles.screenshot, { height: 200 * aspectOf(o, 2400 / 1080) }]}
              accessibilityLabel="The screenshot"
            />
          ) : null}
          {o.text ? (
            <Surface className="gap-1.5 p-4">
              <T variant="caption" className="uppercase">
                Text in the screenshot
              </T>
              <T className="text-[15px] leading-[22px] text-foreground">{o.text}</T>
            </Surface>
          ) : null}
        </View>
      );
    case 'voice':
      return (
        <View className="mt-5 gap-4">
          {media ? (
            <Surface className="p-4">
              <VoicePlayer source={media} />
            </Surface>
          ) : null}
          {o.text ? (
            <Surface className="gap-1.5 p-4">
              <T variant="caption" className="uppercase">
                Transcript
              </T>
              <T className="text-[15px] leading-[22px] text-foreground">{o.text}</T>
            </Surface>
          ) : null}
        </View>
      );
    case 'message':
      return (
        <View className="mt-5">
          <MessageThread messages={messageContext(o, all)} focusId={o.id} tz={tz} />
        </View>
      );
    case 'notification':
      return o.text ? (
        <Surface className="mt-5 gap-1.5 p-4">
          <T variant="caption" className="uppercase">
            What it said
          </T>
          <T className="text-[15px] leading-[22px] text-foreground">{o.text}</T>
        </Surface>
      ) : null;
    default:
      return null;
  }
}

/** Sheet: one piece of evidence, exactly as the phone recorded it. */
export default function EvidenceSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { graph, config, dataset } = useTimeline();
  const synthetic = dataset?.synthetic ?? false;
  const o = graph?.observations.find((x) => x.id === id);

  if (!graph || !config || !o) {
    return <MissingItem what="record" />;
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        padding: GUTTER,
        paddingTop: 28,
        paddingBottom: insets.bottom + 28,
      }}>
      <View className="flex-row items-center gap-3">
        <SourceTile source={o.source} size={40} />
        <View className="flex-1">
          <T variant="meta" className="text-[13px]">
            {SOURCES[o.source].label}
          </T>
          <T variant="headline" numberOfLines={2}>
            {titleOf(o)}
          </T>
        </View>
      </View>

      <View className="mt-3 flex-row flex-wrap gap-2">
        <Chip kind="evidence" label="Evidence" />
        {o.time.clock === 'received' ? (
          <Chip kind="conflict" label="Real time unknown" icon={TriangleAlertIcon} />
        ) : null}
        {synthetic ? <Chip kind="neutral" label="Synthetic demo" icon={FlaskConicalIcon} /> : null}
      </View>

      <Body o={o} all={graph.observations} tz={config.utcOffsetMinutes} />
      <Facts facts={factsOf(o, config)} />
    </ScrollView>
  );
}
