import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import {
  Blockquote,
  InlineLink,
  JokeTaxList,
  SectionHeading,
  TreasuryTable,
} from './typography.fixtures';

/**
 * A page of prose set entirely in the kit's roles: `h1` for the title, `heading`
 * over a rule for a section, `subheading` for the parts inside it and `body` for
 * the paragraphs, with a quote, a list and a table between them. Nothing on the
 * page states a size, a weight or a leading.
 *
 * @name The Joke Tax Chronicles
 */
export default function JokeTax() {
  return (
    <Box gap={24} maxW={680}>
      <Opening />
      <TheJokeTax />
      <TheRevolt />
      <TheEnd />
    </Box>
  );
}

function Opening() {
  return (
    <>
      <Text variant="h1" accessibilityRole="header">
        Taxing Laughter: The Joke Tax Chronicles
      </Text>
      <Text color="textMuted">
        Once upon a time, in a far-off land, there was a very lazy king who spent all day lounging
        on his throne. One day, his advisors came to him with a problem: the kingdom was running out
        of money.
      </Text>
      <SectionHeading>The King's Plan</SectionHeading>
      <Text>
        The king thought long and hard, and finally came up with{' '}
        <InlineLink>a brilliant plan</InlineLink>: he would tax the jokes in the kingdom.
      </Text>
      <Blockquote>
        "After all," he said, "everyone enjoys a good joke, so it's only fair that they should pay
        for the privilege."
      </Blockquote>
    </>
  );
}

function TheJokeTax() {
  return (
    <>
      <Text variant="subheading" accessibilityRole="header">
        The Joke Tax
      </Text>
      <Text>
        The king's subjects were not amused. They grumbled and complained, but the king was firm:
      </Text>
      <JokeTaxList />
      <Text>
        As a result, people stopped telling jokes, and the kingdom fell into a gloom. But there was
        one person who refused to let the king's foolishness get him down: a court jester named
        Jokester.
      </Text>
    </>
  );
}

function TheRevolt() {
  return (
    <>
      <Text variant="subheading" accessibilityRole="header">
        Jokester's Revolt
      </Text>
      <Text>
        Jokester began sneaking into the castle in the middle of the night and leaving jokes all
        over the place: under the king's pillow, in his soup, even in the royal toilet. The king was
        furious, but he couldn't seem to stop Jokester.
      </Text>
      <Text>
        And then, one day, the people of the kingdom discovered that the jokes left by Jokester were
        so funny that they couldn't help but laugh. And once they started laughing, they couldn't
        stop.
      </Text>
    </>
  );
}

function TheEnd() {
  return (
    <>
      <Text variant="subheading" accessibilityRole="header">
        The People's Rebellion
      </Text>
      <Text>
        The people of the kingdom, feeling uplifted by the laughter, started to tell jokes and puns
        again, and soon the entire kingdom was in on the joke.
      </Text>
      <TreasuryTable />
      <Text>
        The king, seeing how much happier his subjects were, realized the error of his ways and
        repealed the joke tax. Jokester was declared a hero, and the kingdom lived happily ever
        after.
      </Text>
      <Text>
        The moral of the story is: never underestimate the power of a good laugh and always be
        careful of bad ideas.
      </Text>
    </>
  );
}
