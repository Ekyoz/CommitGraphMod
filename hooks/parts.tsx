// The small pieces the pane's screens share.
import type { Elements } from 'claude-code'

import { BLANK, icon, type IconName, plate } from './svg'

export type Kit = Pick<Elements['desktop'], 'Box' | 'Text' | 'Button' | 'Svg' | 'Input' | 'Select' | 'Link' | 'Code'>

export function glyph({ Svg }: Kit, name: IconName, color?: string, size = 14) {
  return <Svg source={icon(name, color)} alt="" width={size} height={size} />
}

/** A chip with real text: the plate behind it takes whatever size the text gives. */
export function chip(kit: Kit, key: string, text: string, color: string, options: { icon?: IconName; isStrong?: boolean } = {}) {
  const { Box, Svg, Text } = kit
  return (
    <Box key={key} flexShrink={0} alignItems="center" height={0.9}>
      <Box position="absolute" top={0} left={0} right={0} bottom={0}>
        <Svg source={plate(color, options.isStrong === true)} alt="" width={2000} height={18} />
      </Box>
      <Box alignItems="center" gap={0.4} paddingX={0.7}>
        {options.icon ? glyph(kit, options.icon, color, 12) : null}
        <Text size="caption" weight={options.isStrong ? 'semibold' : 'medium'} wrap="truncate-end">
          {text}
        </Text>
        <Box position="absolute" />
      </Box>
    </Box>
  )
}

/** The app's line of text in a pane, which a Box counts its height in. */
export const LINE_PX = 20

/**
 * A height held by the layout itself, not by a picture. At each redraw the app takes the pictures out
 * for an instant, and with a button focused it lays the page out right then. What a picture alone held
 * up sinks: a shorter page throws the scroll back, and rows that move drag it along.
 */
export const held = (px: number) => px / LINE_PX

/** The room a row's lanes take, in pixels. */
export function spacer({ Svg }: Kit, width: number, height: number) {
  return <Svg source={BLANK} alt="" width={width} height={height} />
}

/** A native button over the whole row: its hover, its focus ring, and no gap in the lanes. */
export function hit({ Box, Button, Svg }: Kit, key: string, label: string, height: number, press: () => unknown) {
  return (
    <Box position="absolute" top={0} left={0} right={0}>
      <Button key={key} plain label={label} onPress={() => press()}>
        <Svg source={BLANK} alt="" width={4000} height={height} />
      </Button>
    </Box>
  )
}
