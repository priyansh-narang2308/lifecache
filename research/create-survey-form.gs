/**
 * LifeCache user survey — creates the Google Form automatically.
 *
 * How to use:
 * 1. Go to https://script.google.com and click "New project".
 * 2. Delete the sample code, paste this whole file, and click Save.
 * 3. Select createLifeCacheSurvey in the toolbar and click Run.
 *    Google will ask you to authorise the script to create a form in your Drive.
 * 4. Open View > Logs (or the Execution log) to get the edit link and the share link.
 * 5. Open the edit link. If Google Forms shows the form as unpublished, click Publish.
 */
function createLifeCacheSurvey() {
  const form = FormApp.create('How do you remember what happened? (3-minute student survey)');
  form.setDescription(
    'I am a student building a privacy-first app for the SpectoV National Hackathon 2026 ' +
    'that helps people reconstruct what happened at an event from the data already on their phone. ' +
    'This anonymous survey takes about 3 minutes. Answers may be quoted anonymously in my hackathon ' +
    'submission. Please do not include personal details about anyone in your answers.'
  );
  form.setProgressBar(true);

  // Section 1 — About you
  form.addSectionHeaderItem().setTitle('About you');

  form.addMultipleChoiceItem()
    .setTitle('What are you currently?')
    .setChoiceValues(['Undergraduate student', 'Postgraduate student', 'Working professional'])
    .showOtherOption(true)
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Which phone do you use?')
    .setChoiceValues(['Android', 'iPhone'])
    .showOtherOption(true)
    .setRequired(true);

  // Section 2 — The last time you needed to remember something
  form.addPageBreakItem().setTitle('The last time you needed to remember something');

  form.addMultipleChoiceItem()
    .setTitle('In the past month, how often did you need to remember exactly what happened at a specific event (when, where, what was said or shared)?')
    .setChoiceValues(['Never', 'Once', '2–3 times', 'Weekly or more'])
    .setRequired(true);

  form.addParagraphTextItem()
    .setTitle('Think of the most recent time. What were you trying to remember? (optional)')
    .setHelpText('Example: "When I submitted the assignment", "What the professor said about the exam", "Where I parked".');

  form.addCheckboxItem()
    .setTitle('Where did you look? (select all that apply)')
    .setChoiceValues([
      'Photos / gallery',
      'Screenshots',
      'WhatsApp or other chats',
      'Voice notes',
      'Calendar',
      'Email',
      'Notes app',
      'Google Maps Timeline / location history',
      'Asked someone',
      'Just tried to remember'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('How long did it take?')
    .setChoiceValues(['Under 2 minutes', '2–10 minutes', '10–30 minutes', 'More than 30 minutes', 'I gave up'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Did you find what you needed?')
    .setChoiceValues(['Yes, completely', 'Partly', 'No'])
    .setRequired(true);

  // Section 3 — Habits
  form.addPageBreakItem().setTitle('Your habits');

  form.addMultipleChoiceItem()
    .setTitle('Roughly how many screenshots do you take in a typical week?')
    .setChoiceValues(['0–5', '6–20', '21–50', 'More than 50'])
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('How often do you deliberately go back to old photos or screenshots to remember something?')
    .setChoiceValues(['Almost never', 'About once a month', 'About once a week', 'Most days'])
    .setRequired(true);

  // Section 4 — Trust and privacy
  form.addPageBreakItem().setTitle('Trust and privacy');

  form.addScaleItem()
    .setTitle('If an AI app summarised "what happened during X" for you, how much would you trust it?')
    .setBounds(1, 5)
    .setLabels('Not at all', 'Completely')
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('What would make you trust it more? (select all that apply)')
    .setChoiceValues([
      'It shows the photo, message or file behind each step',
      'It clearly marks which parts are guesses',
      'It shows how confident it is',
      'It points out when my data contradicts itself',
      'Everything stays on my phone, nothing is uploaded',
      'I can correct it'
    ])
    .showOtherOption(true)
    .setRequired(true);

  form.addMultipleChoiceItem()
    .setTitle('Would you let an app read your photos, location, calendar and app usage if all processing stayed on your phone?')
    .setChoiceValues(['Yes', 'Only some of that data', 'No'])
    .setRequired(true);

  form.addCheckboxItem()
    .setTitle('When would you actually use an app like this? (select all that apply)')
    .setChoiceValues([
      'Recalling college or work events',
      'Proving when I attended or submitted something',
      'Documenting an incident or complaint',
      'Recapping a trip or day out',
      'Helping a family member with memory problems',
      'Finding where I left something',
      'I would not use it'
    ])
    .showOtherOption(true)
    .setRequired(true);

  // Section 5 — Wrap-up
  form.addPageBreakItem().setTitle('Last bit');

  form.addParagraphTextItem()
    .setTitle('Anything else you would want from an app like this, or any worries about it? (optional)');

  form.addTextItem()
    .setTitle('Happy to do a 10-minute chat about this? Leave your email (optional)')
    .setHelpText('Only used to contact you for a short follow-up conversation. Never shared.');

  Logger.log('Edit link (for you): ' + form.getEditUrl());
  Logger.log('Share link (send this): ' + form.getPublishedUrl());
}
