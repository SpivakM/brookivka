import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AIGuideScreen } from '../../src/modules/ai-guide/screens/AIGuideScreen';
import * as aiGuideApi from '../../src/modules/ai-guide/api/aiGuideApi';
import { renderScreen } from '../helpers/renderScreen';

jest.mock('../../src/modules/ai-guide/api/aiGuideApi');
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
}));
const api = aiGuideApi as jest.Mocked<typeof aiGuideApi>;

const route = {
  params: {
    landmarkName: 'Львівська Ратуша',
    initialContext: 'Ратуша на площі Ринок, вежа 65 м.',
    imageUri: 'https://cdn.example/ratusha.jpg',
  },
};

function makeNavigation() {
  return { goBack: jest.fn(), navigate: jest.fn() };
}

async function ask(text: string) {
  await fireEvent.changeText(screen.getByPlaceholderText('Запитати AI-гіда...'), text);
  await fireEvent.press(screen.getByText('➤'));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  api.fetchSuggestedRoutesContext.mockResolvedValue('«Класична прогулянка Львовом» (A -> B)');
  api.sendAiGuideMessage.mockResolvedValue('Вежі Ратуші 65 метрів.');
});

describe('AIGuideScreen', () => {
  it('shows the landmark, its description and a personal greeting', async () => {
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />);

    expect(screen.getByText('ЛЬВІВСЬКА РАТУША')).toBeTruthy();
    expect(screen.getByText('Ратуша на площі Ринок, вежа 65 м.')).toBeTruthy();
    expect(screen.getByText(/Вітаю біля локації «Львівська Ратуша»/)).toBeTruthy();
  });

  it('falls back to the default landmark without route params', async () => {
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} />);
    expect(screen.getByText('ЛЬВІВСЬКА ОПЕРА')).toBeTruthy();
    expect(screen.getByText(/Архітектурна перлина Львова/)).toBeTruthy();
  });

  it('sends the question with landmark, context, routes and language, then shows the answer', async () => {
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />);
    await waitFor(() => expect(api.fetchSuggestedRoutesContext).toHaveBeenCalled());

    await ask('  Яка висота вежі?  ');

    expect(screen.getByText('Яка висота вежі?')).toBeTruthy();
    expect(await screen.findByText('Вежі Ратуші 65 метрів.')).toBeTruthy();
    expect(api.sendAiGuideMessage).toHaveBeenCalledWith(
      {
        landmarkName: 'Львівська Ратуша',
        context: 'Ратуша на площі Ринок, вежа 65 м.',
        userMessage: 'Яка висота вежі?',
        suggestedRoutesContext: '«Класична прогулянка Львовом» (A -> B)',
        language: 'uk',
      },
      null,
    );
    // the input is cleared after sending
    expect(screen.getByPlaceholderText('Запитати AI-гіда...').props.value).toBe('');
  });

  it('shows a thinking indicator while waiting and blocks a second question', async () => {
    let resolve!: (v: string) => void;
    api.sendAiGuideMessage.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />);

    await fireEvent.changeText(screen.getByPlaceholderText('Запитати AI-гіда...'), 'Перше питання');
    // Not awaited: the press only settles once the (held back) reply arrives.
    const firstPress = fireEvent.press(screen.getByText('➤'));
    expect(await screen.findByText('Гід готує відповідь...')).toBeTruthy();

    // While waiting, the input is read-only, so a second question can't be sent.
    expect(screen.getByPlaceholderText('Запитати AI-гіда...').props.editable).toBe(false);
    expect(api.sendAiGuideMessage).toHaveBeenCalledTimes(1);

    resolve('Готово');
    await firstPress;
    expect(await screen.findByText('Готово')).toBeTruthy();
    expect(screen.queryByText('Гід готує відповідь...')).toBeNull();
  });

  it('does not send an empty or whitespace-only question', async () => {
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />);
    await ask('   ');
    expect(api.sendAiGuideMessage).not.toHaveBeenCalled();
  });

  it('uses a fallback text when the answer is empty', async () => {
    api.sendAiGuideMessage.mockResolvedValueOnce('');
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />);
    await ask('Питання');
    expect(await screen.findByText(/не вдалося сформувати відповідь/)).toBeTruthy();
  });

  it('shows an error message in the chat when the backend fails', async () => {
    api.sendAiGuideMessage.mockRejectedValueOnce(new Error('500'));
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />);
    await ask('Питання');
    expect(await screen.findByText(/Не вдалося зв’язатися з AI-гідом/)).toBeTruthy();
  });

  it('sends the token of a logged-in user', async () => {
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />, { loggedIn: true });
    await waitFor(() => expect(screen.getByText('ЛЬВІВСЬКА РАТУША')).toBeTruthy());
    await new Promise<void>((r) => setTimeout(r, 0)); // let the stored session load
    await ask('Питання');
    await waitFor(() => expect(api.sendAiGuideMessage).toHaveBeenCalledWith(expect.any(Object), 'tok'));
  });

  it('talks in English when the app is in English', async () => {
    await renderScreen(<AIGuideScreen navigation={makeNavigation()} route={route} />, { language: 'en' });

    expect(await screen.findByPlaceholderText('Ask the AI guide...')).toBeTruthy();
    await fireEvent.changeText(screen.getByPlaceholderText('Ask the AI guide...'), 'How tall?');
    await fireEvent.press(screen.getByText('➤'));
    await waitFor(() =>
      expect(api.sendAiGuideMessage).toHaveBeenCalledWith(expect.objectContaining({ language: 'en' }), null),
    );
  });

  it('goes back from the header', async () => {
    const navigation = makeNavigation();
    await renderScreen(<AIGuideScreen navigation={navigation} route={route} />);
    await fireEvent.press(screen.getByText('‹'));
    expect(navigation.goBack).toHaveBeenCalled();
  });
});
