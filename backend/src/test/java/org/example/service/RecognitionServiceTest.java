package org.example.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.example.dto.RecognitionMatchResponseDto;
import org.example.entity.Landmark;
import org.example.repository.LandmarkRepository;
import org.example.repository.LandmarkRepository.NearbyLandmarkProjection;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.example.TestData.landmark;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for {@link RecognitionService}. The AI service is replaced by a tiny in-process
 * HTTP server so the real RestClient + multipart encoding is exercised.
 */
class RecognitionServiceTest {

    private static final double LAT = 49.8418;
    private static final double LNG = 24.0316;

    private LandmarkRepository landmarkRepository;
    private RecognitionService service;
    private HttpServer aiServer;

    private final AtomicReference<String> lastAiRequestBody = new AtomicReference<>();
    private final AtomicInteger aiCalls = new AtomicInteger();
    private volatile int aiStatus = 200;
    private volatile String aiResponse = "{}";

    private final MockMultipartFile image =
            new MockMultipartFile("image", "frame.jpg", "image/jpeg", new byte[]{(byte) 0xFF, (byte) 0xD8, 1, 2});

    @BeforeEach
    void setUp() throws IOException {
        aiServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        aiServer.createContext("/recognition/match", exchange -> {
            aiCalls.incrementAndGet();
            lastAiRequestBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.ISO_8859_1));
            byte[] out = aiResponse.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(aiStatus, out.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(out);
            }
        });
        aiServer.start();

        landmarkRepository = mock(LandmarkRepository.class);
        service = new RecognitionService(landmarkRepository, new ObjectMapper());
        ReflectionTestUtils.setField(service, "aiServiceUrl", "http://127.0.0.1:" + aiServer.getAddress().getPort());
        ReflectionTestUtils.setField(service, "defaultSearchRadiusMeters", 150.0);
    }

    @AfterEach
    void tearDown() {
        try {
            aiServer.stop(0);
        } catch (IllegalStateException ignored) {
            // already stopped by the test
        }
    }

    private static NearbyLandmarkProjection nearby(long id, String name, String type, double distance, Double bearing) {
        NearbyLandmarkProjection p = mock(NearbyLandmarkProjection.class);
        when(p.getId()).thenReturn(id);
        when(p.getName()).thenReturn(name);
        when(p.getObjectType()).thenReturn(type);
        when(p.getDistanceMeters()).thenReturn(distance);
        when(p.getBearingDegrees()).thenReturn(bearing);
        when(p.getVisibilityRadiusMeters()).thenReturn(150.0);
        return p;
    }

    private void givenNearby(NearbyLandmarkProjection... rows) {
        List<NearbyLandmarkProjection> list = List.of(rows);
        when(landmarkRepository.findNearbyLandmarks(anyDouble(), anyDouble(), anyDouble())).thenReturn(list);
    }

    private static String aiMatch(String status, Long bestId) {
        String best = bestId == null ? "null" : """
                {"landmarkId":%d,"name":"Ратуша","score":0.91,"visualScore":0.95,"geoScore":0.8,
                 "headingScore":null,"distanceMeters":33.3,"bearingDegrees":12.5,"objectType":"BUILDING",
                 "matchedViewId":"s3_view_1"}""".formatted(bestId);
        String candidates = bestId == null ? "[]" : "[" + best + "]";
        return """
                {"status":"%s","requestId":"ai-req-1","bestMatch":%s,"candidates":%s,
                 "detectionFallback":false,"modelVersion":"recognition-v1","processingMs":321}
                """.formatted(status, best, candidates);
    }

    // ------------------------------------------------------------------ validation

    @Test
    void emptyImageIs400() {
        MockMultipartFile empty = new MockMultipartFile("image", new byte[0]);
        assertThatThrownBy(() -> service.recognizeLandmark(empty, LAT, LNG, null, null, null, "uk"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        assertThatThrownBy(() -> service.recognizeLandmark(null, LAT, LNG, null, null, null, "uk"))
                .isInstanceOf(ResponseStatusException.class);
    }

    @ParameterizedTest
    @CsvSource({"90.1, 24", "-90.1, 24", "49, 180.1", "49, -180.1"})
    void invalidCoordinatesAre400(double lat, double lng) {
        assertThatThrownBy(() -> service.recognizeLandmark(image, lat, lng, null, null, null, "uk"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        verify(landmarkRepository, never()).findNearbyLandmarks(anyDouble(), anyDouble(), anyDouble());
    }

    // ------------------------------------------------------------------ geo search

    @Test
    void noNearbyLandmarksShortCircuitsWithoutCallingAi() {
        when(landmarkRepository.findNearbyLandmarks(anyDouble(), anyDouble(), anyDouble())).thenReturn(List.of());

        RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, null, null, null, "uk");

        assertThat(result.getStatus()).isEqualTo("NOT_FOUND");
        assertThat(result.getRequestId()).isNotBlank();
        assertThat(result.getCandidates()).isEmpty();
        assertThat(result.getMatchedLandmark()).isNull();
        assertThat(aiCalls.get()).isZero();
    }

    @ParameterizedTest(name = "accuracy={0} → radius={1}")
    @CsvSource({",150", "-5,150", "0,150", "30,180", "100,250", "500,250"})
    void searchRadiusGrowsWithGpsAccuracyUpTo100m(Double accuracy, double expectedRadius) {
        when(landmarkRepository.findNearbyLandmarks(anyDouble(), anyDouble(), anyDouble())).thenReturn(List.of());
        service.recognizeLandmark(image, LAT, LNG, accuracy, null, null, "uk");
        verify(landmarkRepository).findNearbyLandmarks(eq(LAT), eq(LNG), eq(expectedRadius));
    }

    // ------------------------------------------------------------------ AI call

    @Test
    void matchedResultIsEnrichedWithLandmarkDetails() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, 12.5));
        aiResponse = aiMatch("MATCHED", 1L);
        when(landmarkRepository.findById(1L)).thenReturn(Optional.of(
                landmark(1L, "Львівська Ратуша", LNG, LAT, "https://cdn/1/a.jpg")));

        RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, 10.0, 45.0, 5.0, "uk");

        assertThat(result.getStatus()).isEqualTo("MATCHED");
        assertThat(result.getRequestId()).isEqualTo("ai-req-1");
        assertThat(result.getModelVersion()).isEqualTo("recognition-v1");
        assertThat(result.getProcessingMs()).isEqualTo(321);
        assertThat(result.getBestMatch().getScore()).isEqualTo(0.91);
        assertThat(result.getCandidates()).hasSize(1);
        assertThat(result.getMatchedLandmark()).isNotNull();
        assertThat(result.getMatchedLandmark().getName()).isEqualTo("Львівська Ратуша");
        assertThat(result.getMatchedLandmark().getPhotoUrl()).isEqualTo("https://cdn/1/a.jpg");
        assertThat(result.getMatchedLandmark().getLatitude()).isEqualTo(LAT);
        assertThat(result.getMatchedLandmark().getDistanceMeters()).isEqualTo(33.3);
        assertThat(result.getMatchedLandmark().getBearingDegrees()).isEqualTo(12.5);
    }

    @Test
    void uncertainResultAlsoReturnsLandmark() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiResponse = aiMatch("UNCERTAIN", 1L);
        when(landmarkRepository.findById(1L)).thenReturn(Optional.of(landmark(1L, "Ратуша", LNG, LAT)));

        RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, null, null, null, "uk");

        assertThat(result.getStatus()).isEqualTo("UNCERTAIN");
        assertThat(result.getMatchedLandmark()).isNotNull();
        assertThat(result.getMatchedLandmark().getPhotoUrl()).isNull();
    }

    @Test
    void notFoundFromAiDoesNotLoadLandmark() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiResponse = aiMatch("NOT_FOUND", null);

        RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, null, null, null, "uk");

        assertThat(result.getStatus()).isEqualTo("NOT_FOUND");
        assertThat(result.getMatchedLandmark()).isNull();
        assertThat(result.getCandidates()).isEmpty();
        verify(landmarkRepository, never()).findById(anyLong());
    }

    @Test
    void bestMatchMissingFromDatabaseYieldsNullLandmark() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiResponse = aiMatch("MATCHED", 99L);
        when(landmarkRepository.findById(99L)).thenReturn(Optional.empty());

        RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, null, null, null, "uk");
        assertThat(result.getStatus()).isEqualTo("MATCHED");
        assertThat(result.getMatchedLandmark()).isNull();
    }

    @Test
    void sendsImageCoordinatesCandidatesAndOptionalSensors() {
        givenNearby(
                nearby(1, "Ратуша", "BUILDING", 33.3, 12.5),
                nearby(2, "Нептун", null, 80.0, null)
        );
        aiResponse = aiMatch("NOT_FOUND", null);

        service.recognizeLandmark(image, LAT, LNG, 12.0, 87.5, 10.0, "uk");

        String body = lastAiRequestBody.get();
        assertThat(body).contains("name=\"image\"", "filename=\"frame.jpg\"");
        assertThat(body).contains("name=\"latitude\"", String.valueOf(LAT));
        assertThat(body).contains("name=\"longitude\"", String.valueOf(LNG));
        assertThat(body).contains("name=\"gpsAccuracyMeters\"", "12.0");
        assertThat(body).contains("name=\"headingDegrees\"", "87.5");
        assertThat(body).contains("name=\"headingAccuracy\"", "10.0");
        assertThat(body).contains("name=\"candidatesJson\"");
        assertThat(body).contains("\"landmarkId\":1", "\"landmarkId\":2");
        // A missing objectType defaults to BUILDING for the AI service.
        assertThat(body).doesNotContain("\"objectType\":null");
    }

    @Test
    void omitsSensorFieldsThatAreNotProvided() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiResponse = aiMatch("NOT_FOUND", null);

        service.recognizeLandmark(image, LAT, LNG, null, null, null, "uk");

        assertThat(lastAiRequestBody.get())
                .doesNotContain("name=\"gpsAccuracyMeters\"")
                .doesNotContain("name=\"headingDegrees\"")
                .doesNotContain("name=\"headingAccuracy\"");
    }

    @Test
    void englishRequestUsesEnglishLandmarkTexts() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiResponse = aiMatch("MATCHED", 1L);
        Landmark l = landmark(1L, "Львівська Ратуша", LNG, LAT);
        l.setNameEn("Lviv City Hall");
        l.setDescriptionEn("City hall on Market Square");
        l.setCategoryEn("Architecture");
        when(landmarkRepository.findById(1L)).thenReturn(Optional.of(l));

        RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, null, null, null, "en");

        assertThat(result.getMatchedLandmark().getName()).isEqualTo("Lviv City Hall");
        assertThat(result.getMatchedLandmark().getDescription()).isEqualTo("City hall on Market Square");
        assertThat(result.getMatchedLandmark().getCategory()).isEqualTo("Architecture");
    }

    @Test
    void englishFallsBackToUkrainianWhenTranslationIsMissing() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiResponse = aiMatch("MATCHED", 1L);
        Landmark l = landmark(1L, "Львівська Ратуша", LNG, LAT);
        l.setNameEn("  ");
        when(landmarkRepository.findById(1L)).thenReturn(Optional.of(l));

        RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, null, null, null, "EN");

        assertThat(result.getMatchedLandmark().getName()).isEqualTo("Львівська Ратуша");
        assertThat(result.getMatchedLandmark().getDescription()).isEqualTo("Опис Львівська Ратуша");
    }

    @Test
    void ukrainianOrUnknownLanguageIgnoresEnglishTexts() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiResponse = aiMatch("MATCHED", 1L);
        Landmark l = landmark(1L, "Львівська Ратуша", LNG, LAT);
        l.setNameEn("Lviv City Hall");
        when(landmarkRepository.findById(1L)).thenReturn(Optional.of(l));

        for (String lang : new String[]{"uk", "de", null}) {
            RecognitionMatchResponseDto result = service.recognizeLandmark(image, LAT, LNG, null, null, null, lang);
            assertThat(result.getMatchedLandmark().getName()).as("lang=%s", lang).isEqualTo("Львівська Ратуша");
        }
    }

    @Test
    void aiServerErrorBecomes502() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiStatus = 500;
        aiResponse = "{\"detail\":\"boom\"}";

        assertThatThrownBy(() -> service.recognizeLandmark(image, LAT, LNG, null, null, null, "uk"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY));
    }

    @Test
    void unreachableAiServiceBecomes502() {
        givenNearby(nearby(1, "Ратуша", "BUILDING", 33.3, null));
        aiServer.stop(0);

        assertThatThrownBy(() -> service.recognizeLandmark(image, LAT, LNG, null, null, null, "uk"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.BAD_GATEWAY));
    }
}
