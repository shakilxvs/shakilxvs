/**
 * Launch switches. Flip `showPlaceholders` to false before launch: it hides every labelled
 * placeholder slot (client logos, testimonials, sample team members, sample roles, sample
 * LogBook posts, "[Verified figure]" outcome slots). Real content is never affected.
 */
export const FLAGS: { readonly showPlaceholders: boolean } = {
  showPlaceholders: true,
};

export const showPlaceholders: boolean = FLAGS.showPlaceholders;
