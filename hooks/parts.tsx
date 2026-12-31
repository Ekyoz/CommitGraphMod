// The small pieces the pane's screens share.
import type { Elements } from 'claude-code'

import { BLANK, icon, type IconName, plate } from './svg'

export type Kit = Pick<Elements['desktop'], 'Box' | 'Text' | 'Button' | 'Svg' | 'Input' | 'Select' | 'Link' | 'Code'>

export function glyph({ Svg }: Kit, name: IconName, color?: string, size = 14) {
  return <Svg source={icon(name, color)} alt="" width={size} height={size} />
}

export type PressArgument = Parameters<Parameters<Kit['Button']>[0]['onPress']>[0]

export type Tool = { key: string; name: IconName; label: string; press: Parameters<Kit['Button']>[0]['onPress']; isTurning?: boolean }

/**
 * Buttons that are icons, with the app's own plate where they stand among words. The app shows no name for
 * one, so its name comes up beside them under the pointer.
 */
export function tools({ Box, Button, Svg, Text }: Kit, list: Tool[], isOnPlate = false) {
  return (
    <Box flexShrink={0} alignItems="center" gap="xs">
      <Box width={0} height={1.4}>
        {list.map(({ key, label }) => (
          <Box
            position="absolute"
            top={0}
            bottom={0}
            right={0}
            display="none"
            hover={{ scope: `tool:${key}`, display: 'flex' }}
            width={Math.ceil(label.length * 0.85) + 2}
            alignItems="center"
            justifyContent="center"
            backgroundColor="userMessageBackground"
          >
            <Text size="caption" wrap="truncate-end">
              {label}
            </Text>
          </Box>
        ))}
      </Box>
      {list.map(({ key, name, label, press, isTurning }) => (
        // A scope alone lights nothing: the app wants the hovered one to change too, if only to what it is.
        <Button key={key} plain={isOnPlate ? undefined : true} label={label} onPress={press} hover={{ scope: `tool:${key}`, dimColor: false }}>
          <Box alignItems="center" justifyContent="center" width={isOnPlate ? undefined : 4} height={isOnPlate ? undefined : 1.35}>
            <Svg source={icon(name, undefined, isTurning)} alt="" width={16} height={16} />
          </Box>
        </Button>
      ))}
    </Box>
  )
}

/** The plate of what is open, with the app's round corners: only a border has them, so it is there and not seen. */
export const lit = (isLit: boolean, color: string) => ({ borderStyle: 'round', borderColor: 'rgba(0,0,0,0)', backgroundColor: isLit ? color : undefined })

/** An icon that tells something, and says it in words beside itself under the pointer. */
export function mark({ Box, Svg, Text }: Kit, key: string, name: IconName, label: string, color: string) {
  return (
    <Box key={`mark:${key}`} flexShrink={0} alignItems="center">
      <Svg source={icon(name, color)} alt={label} width={14} height={14} />
      <Box
        position="absolute"
        top={0}
        bottom={0}
        right={2.4}
        display="none"
        hover={{ display: 'flex' }}
        width={Math.ceil(label.length * 0.85) + 2}
        alignItems="center"
        justifyContent="center"
        backgroundColor="userMessageBackgroundHover"
      >
        <Text size="caption" wrap="truncate-end">
          {label}
        </Text>
      </Box>
    </Box>
  )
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

/** What one column of the pane measures, in pixels. */
export const COLUMN_PX = 8.3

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
export function hit({ Box, Button, Svg }: Kit, key: string, label: string, height: number, press: (e: PressArgument) => unknown) {
  return (
    <Box position="absolute" top={0} left={0} right={0}>
      <Button key={key} plain label={label} onPress={async e => press(e)}>
        <Svg source={BLANK} alt="" width={4000} height={height} />
      </Button>
    </Box>
  )
}
