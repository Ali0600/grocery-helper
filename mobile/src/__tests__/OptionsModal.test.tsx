// The Options sheet's server section offers only what an anonymous caller may do. The
// admin-only wipe was removed with the client credential it needed: the app ships no admin
// token, so an in-app button for an admin endpoint could only ever fail (or, worse, tempt
// someone to put the token back into the public bundle).

import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { OptionsModal } from '../components/OptionsModal';

const props = () => ({
  visible: true,
  plz: '10115',
  updatedAt: null,
  apiBase: 'https://api.example.test',
  onClose: jest.fn(),
  onClearCache: jest.fn().mockResolvedValue('cleared'),
  onResetAll: jest.fn().mockResolvedValue('reset'),
  onRescrape: jest.fn().mockResolvedValue('Re-scraped 5 offers for 10115.'),
});

describe('OptionsModal', () => {
  it('offers no server wipe — only the public re-scrape', async () => {
    await render(<OptionsModal {...props()} />);
    expect(screen.getByText('ON THE SERVER')).toBeTruthy();
    expect(screen.getByText('Re-scrape deals (10115)')).toBeTruthy();
    expect(screen.queryByText(/wipe/i)).toBeNull();
  });

  it('still runs the re-scrape and shows its result', async () => {
    const p = props();
    await render(<OptionsModal {...p} />);
    await fireEvent.press(screen.getByText('Re-scrape deals (10115)'));
    expect(p.onRescrape).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Re-scraped 5 offers for 10115.')).toBeTruthy();
  });
});
