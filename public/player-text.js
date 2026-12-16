(function(root) {
  const groups = {
    'Branding & connection': {
      pageTitle: ['Browser page title', 'StrikeOne eBuzzer'],
      brand: ['Phone header', 'StrikeOne'],
      device: ['Phone footer', '{device}'],
      connecting: ['Connection badge: connecting', 'connecting…'],
      online: ['Connection badge: online', 'online'],
      offline: ['Connection badge: offline', 'offline'],
      connectingStatus: ['Initial connection message', 'Connecting…'],
      waitingButton: ['Initial button label', 'WAITING…'],
      playerLabel: ['Player number inside button', '#{playerId}'],
      rankFirst: ['Rank 1 label', '1st'],
      rankSecond: ['Rank 2 label', '2nd'],
      rankThird: ['Rank 3 label', '3rd'],
      rankOther: ['Other rank labels', '{number}th'],
    },
    'Locked, live & buzzing': {
      lockedButton: ['Locked button', 'LOCKED'],
      lockedStatus: ['Locked message', 'Buzzer is locked — wait for the host.'],
      liveButton: ['Armed button', 'TAP!'],
      liveStatus: ['Armed message', 'BUZZER LIVE — smash it!'],
      pendingButton: ['Button while awaiting server rank', '…'],
      pendingStatus: ['Message while awaiting server rank', 'Buzz recorded! Waiting for result…'],
      rankedButton: ['Rank inside pressed button', '{rank}'],
      rankedLabel: ['Pressed button subtitle', 'BUZZER POSITION'],
      firstBuzzStatus: ['First buzzer message', '1st to buzz — your turn to answer. A correct answer wins.'],
      rankedStatus: ['Other buzzers message', '{rank} to buzz — wait for your answering turn.'],
    },
    'Answer turns & results': {
      winnerButton: ['Winner button', 'CONGRATS!'],
      winnerLabel: ['Winner button subtitle', 'WINNER · BUZZED {rank}'],
      correctWinner: ['Correct-answer winner message', 'Correct answer — you win Session #{session}!'],
      buzzerWinner: ['Buzzer-only winner message', 'You are the buzzer winner of Session #{session}!'],
      buzzerOther: ['Buzzer-only: another winner selected', 'You buzzed {rank} — the host has selected another ranked winner.'],
      buzzerWaiting: ['Buzzer-only: waiting for winner', 'You buzzed {rank} — waiting for a winner.'],
      wrongStatus: ['Wrong-answer message', 'Answer marked wrong — answering passes to the next eligible rank.'],
      replacedStatus: ['Winner changed message', 'The host changed the winner. Your buzzer position remains {rank}.'],
      otherWinner: ['Another correct-answer winner selected', 'The host has selected the correct-answer winner.'],
      submittedStatus: ['Submitted answer: main message', 'Answer submitted — waiting for review.'],
      yourTurn: ['Your answering turn: main message', '{rank} to buzz — your turn to answer.'],
      waitingTurn: ['Waiting for answering turn: main message', 'You buzzed {rank} — waiting for your answering turn.'],
      spotlightTitle: ['Spotlight large heading', 'WINNER'],
      spotlightSubtitle: ['Spotlight subtitle', 'SESSION WINNER · BUZZED {rank}'],
    },
    'Names & recording controls': {
      responseAria: ['Answer overlay accessibility label', 'Your response'],
      responseHeading: ['Answer overlay heading', 'Your answer'],
      responseSession: ['Answer overlay session label', 'Session #{session}'],
      namePlaceholder: ['Name field placeholder', 'Your name'],
      saveName: ['Save-name button', 'Save name'],
      recordAudio: ['Audio recording button', 'Press to record Audio to Answer'],
      recordVideo: ['Video recording button', 'Press to record Video to Answer'],
      stopRecording: ['Stop and submit button', 'Stop recording & submit answer'],
      resubmit: ['Resubmit button', 'Resubmit answer'],
      waveformAria: ['Waveform accessibility label', 'Live microphone waveform'],
      timer: ['Recording timer format', '{time} / 00:30'],
      recordingHint: ['Initial recording instructions', 'Record up to 30 seconds. Your answer is shared with the host.'],
      nameFirst: ['Save-name-first instructions', 'Save your name first to access recording options.'],
      audioPermission: ['Microphone permission instructions', 'Allow microphone access to record.'],
      videoPermission: ['Camera and microphone permission instructions', 'Allow microphone and camera access to record.'],
      audioKind: ['Audio recording type label', 'audio'],
      videoKind: ['Video recording type label', 'video'],
      recording: ['Recording in progress instructions', 'Recording {kind}… Press Stop recording & submit when finished.'],
      waveformUnavailable: ['Waveform unavailable', 'Recording; live waveform is unavailable on this browser.'],
    },
    'Submission & review status': {
      submitting: ['Uploading message', 'Submitting answer…'],
      saved: ['Saved message', 'Saved successfully.'],
      submitted: ['Submitted answer confirmation', 'Answer submitted successfully. Waiting for the host to review.'],
      wrong: ['Wrong-answer confirmation', 'Your answer was marked wrong. The next eligible ranked participant can now answer.'],
      correct: ['Correct-answer confirmation', 'Correct answer — you are the session winner!'],
      superseded: ['Replaced-winner confirmation', 'The host revised the markings. Another participant is now the winner.'],
      turnReady: ['Your-turn status panel', 'It is your turn to answer.'],
      turnWaiting: ['Waiting-turn status panel', 'Waiting for your turn to answer.'],
      retryRequested: ['Resubmission requested instructions', 'The host or you requested a resubmission. Record your answer again.'],
    },
    'Device support & errors': {
      torchUnsupported: ['Hardware flashlight unsupported', 'Hardware flashlight unsupported — using screen flash when you win.'],
      torchEnabled: ['Flashlight enabled', 'Phone flashlight enabled'],
      torchUnavailable: ['Flashlight access unavailable', 'Torch unavailable — using screen flash instead'],
      torchFailed: ['Flashlight operation failed', 'Flashlight unavailable — using screen flash'],
      vibrationUnavailable: ['Vibration unsupported', 'Note: this device does not support web vibration'],
      uploadTooLarge: ['File size limit exceeded', 'File exceeds 5 MB. Please record a shorter answer.'],
      uploadFailed: ['Upload failed', 'Upload failed. Please record again to retry.'],
      retryFailed: ['Resubmission request failed', 'Could not request resubmission.'],
      recordingUnsupported: ['Recording unsupported', 'Recording is not supported in this browser.'],
      recordingTooLarge: ['Recording too large', 'Recording too large; please try a shorter answer.'],
      recordingFailed: ['Recording failed', 'Recording failed. Please retry.'],
      mediaUnavailable: ['Camera/microphone access failed', 'Camera/microphone unavailable or permission denied. Check browser permissions and retry.'],
      errorDisabled: ['Server: response disabled', 'This response option is disabled or no buzz was recorded.'],
      errorTurn: ['Server: wrong answering turn', 'It is not your turn to answer.'],
      errorRevision: ['Server: answer request changed', 'Answer request changed. Please record again.'],
      errorSubmitted: ['Server: already submitted', 'Answer already submitted. Request a resubmission first.'],
      errorNameFirst: ['Server: name required', 'Save your name before sending media.'],
      errorName: ['Server: invalid name', 'Enter a name (1–60 characters).'],
      errorMedia: ['Server: invalid media', 'Unsupported media or file exceeds 5 MB.'],
      errorStorage: ['Server: temporary storage full', 'Temporary storage full. Ask the host to download recordings and reset.'],
      errorParticipant: ['Server: participant/session missing', 'Participant or session not found.'],
      errorAnswering: ['Server: answering disabled', 'Answering mode is disabled.'],
      errorAuth: ['Server: unauthorized', 'Not authorized.'],
      errorChanged: ['Server: review changed', 'Answer changed. Refresh and retry.'],
      errorNoTurn: ['Server: no prior answering turn', 'This participant has not had an answering turn yet.'],
      errorRetry: ['Server: resubmission not allowed', 'Only the current answering participant or winner can resubmit.'],
      errorAction: ['Server: invalid action', 'Unknown review action.'],
      otherError: ['Other server error', '{error}'],
    },
  };
  const fields = Object.entries(groups).flatMap(([group, entries]) => Object.entries(entries).map(([key, [label, text]]) => ({ key, group, label, text })));
  const defaults = Object.fromEntries(fields.map(field => [field.key, field.text]));
  const placeholders = ['playerId', 'rank', 'number', 'session', 'device', 'kind', 'time', 'error'];
  function format(key, values = defaults, variables = {}) {
    const template = Object.hasOwn(values, key) ? values[key] : defaults[key] || '';
    return template.replace(/\{([a-zA-Z]+)\}/g, (match, name) => Object.hasOwn(variables, name) ? String(variables[name]) : match);
  }
  function ordinal(number, values = defaults) {
    return format(number === 1 ? 'rankFirst' : number === 2 ? 'rankSecond' : number === 3 ? 'rankThird' : 'rankOther', values, { number });
  }
  function validate(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Expected a text-settings object.';
    for (const [key, text] of Object.entries(value)) {
      if (!Object.hasOwn(defaults, key)) return 'Unknown text field: ' + key;
      if (typeof text !== 'string' || text.length > 500) return 'Each text must be a string of at most 500 characters: ' + key;
      for (const [, name] of text.matchAll(/\{([^{}]+)\}/g)) {
        if (!placeholders.includes(name)) return 'Unknown placeholder {' + name + '} in ' + key;
      }
    }
    return null;
  }
  const api = { fields, defaults, placeholders, format, ordinal, validate };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlayerText = api;
})(typeof window === 'undefined' ? globalThis : window);
