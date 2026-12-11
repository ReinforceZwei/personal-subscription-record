import { Switch, createTheme } from '@mantine/core'

export const theme = createTheme({
  primaryColor: 'yellow',
  defaultRadius: 'md',
  components: {
    Switch: Switch.extend({
      defaultProps: {
        withThumbIndicator: false,
      },
    }),
  },
})
