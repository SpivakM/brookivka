package org.example.controller;

import org.example.dto.AiChatRequestDto;
import org.example.dto.RecognitionMatchResponseDto;
import org.example.service.GroqGuideService;
import org.example.service.RecognitionService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({RecognitionController.class, AiGuideController.class})
class RecognitionAndAiGuideControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockBean
    private RecognitionService recognitionService;

    @MockBean
    private GroqGuideService groqGuideService;

    private final MockMultipartFile image =
            new MockMultipartFile("image", "frame.jpg", "image/jpeg", new byte[]{1, 2, 3});

    // ------------------------------------------------------------------ recognition

    @Test
    void recognitionForwardsAllFieldsAndReturnsServiceResult() throws Exception {
        when(recognitionService.recognizeLandmark(any(), eq(49.8418), eq(24.0316), eq(12.0), eq(87.5), eq(10.0), eq("uk")))
                .thenReturn(RecognitionMatchResponseDto.builder()
                        .status("MATCHED")
                        .requestId("req-1")
                        .candidates(List.of())
                        .detectionFallback(false)
                        .modelVersion("recognition-v1")
                        .processingMs(120)
                        .build());

        mvc.perform(multipart("/api/recognition/match").file(image)
                        .param("latitude", "49.8418")
                        .param("longitude", "24.0316")
                        .param("gpsAccuracyMeters", "12")
                        .param("headingDegrees", "87.5")
                        .param("headingAccuracy", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("MATCHED"))
                .andExpect(jsonPath("$.requestId").value("req-1"))
                .andExpect(jsonPath("$.modelVersion").value("recognition-v1"))
                .andExpect(jsonPath("$.processingMs").value(120));
    }

    @Test
    void optionalSensorFieldsMayBeOmitted() throws Exception {
        when(recognitionService.recognizeLandmark(any(), anyDouble(), anyDouble(), isNull(), isNull(), isNull(), eq("uk")))
                .thenReturn(RecognitionMatchResponseDto.builder().status("NOT_FOUND").build());

        mvc.perform(multipart("/api/recognition/match").file(image)
                        .param("latitude", "49.84")
                        .param("longitude", "24.03"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NOT_FOUND"));
    }

    @Test
    void languageParameterIsForwarded() throws Exception {
        when(recognitionService.recognizeLandmark(any(), anyDouble(), anyDouble(), any(), any(), any(), eq("en")))
                .thenReturn(RecognitionMatchResponseDto.builder().status("MATCHED").build());

        mvc.perform(multipart("/api/recognition/match").file(image)
                        .param("latitude", "49.84")
                        .param("longitude", "24.03")
                        .param("lang", "en"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("MATCHED"));
    }

    @Test
    void missingImageOrCoordinatesIs400() throws Exception {
        mvc.perform(multipart("/api/recognition/match").param("latitude", "1").param("longitude", "2"))
                .andExpect(status().isBadRequest());
        mvc.perform(multipart("/api/recognition/match").file(image).param("latitude", "1"))
                .andExpect(status().isBadRequest());
        verify(recognitionService, never()).recognizeLandmark(any(), anyDouble(), anyDouble(), any(), any(), any(), any());
    }

    @Test
    void serviceErrorsKeepTheirStatus() throws Exception {
        when(recognitionService.recognizeLandmark(any(), anyDouble(), anyDouble(), any(), any(), any(), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.BAD_GATEWAY, "AI recognition service is unavailable"));

        mvc.perform(multipart("/api/recognition/match").file(image)
                        .param("latitude", "49.84")
                        .param("longitude", "24.03"))
                .andExpect(status().isBadGateway());
    }

    // ------------------------------------------------------------------ AI guide

    @Test
    void chatPassesBodyAndAuthHeaderToTheService() throws Exception {
        when(groqGuideService.askGuide(any(AiChatRequestDto.class), eq("Bearer tok")))
                .thenReturn("Ратушу збудували у 1835 році.");

        mvc.perform(post("/api/ai-guide/chat")
                        .header("Authorization", "Bearer tok")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"landmarkName":"Ратуша","context":"Опис","userMessage":"Коли збудували?",
                                 "suggestedRoutesContext":"«Класична» (A -> B)","language":"en"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("Ратушу збудували у 1835 році."));

        ArgumentCaptor<AiChatRequestDto> captor = ArgumentCaptor.forClass(AiChatRequestDto.class);
        verify(groqGuideService).askGuide(captor.capture(), eq("Bearer tok"));
        assertThat(captor.getValue().getLandmarkName()).isEqualTo("Ратуша");
        assertThat(captor.getValue().getUserMessage()).isEqualTo("Коли збудували?");
        assertThat(captor.getValue().getSuggestedRoutesContext()).isEqualTo("«Класична» (A -> B)");
        assertThat(captor.getValue().getLanguage()).isEqualTo("en");
    }

    @Test
    void chatWorksForGuests() throws Exception {
        when(groqGuideService.askGuide(any(AiChatRequestDto.class), isNull())).thenReturn("Привіт!");

        mvc.perform(post("/api/ai-guide/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"landmarkName\":\"Опера\",\"userMessage\":\"Привіт\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("Привіт!"));
    }
}
