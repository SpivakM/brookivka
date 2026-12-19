package org.example.controller;

import org.example.entity.Landmark;
import org.example.repository.LandmarkRepository;
import org.example.repository.LandmarkRepository.NearbyLandmarkProjection;
import org.example.service.LandmarkMediaService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.example.TestData.landmark;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(LandmarkController.class)
class LandmarkControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockBean
    private LandmarkRepository landmarkRepository;

    @MockBean
    private LandmarkMediaService landmarkMediaService;

    private static NearbyLandmarkProjection projection(Long id, String name, String objectType, String photosRaw) {
        NearbyLandmarkProjection p = mock(NearbyLandmarkProjection.class);
        when(p.getId()).thenReturn(id);
        when(p.getName()).thenReturn(name);
        when(p.getDescription()).thenReturn("desc");
        when(p.getBuildYear()).thenReturn(1835);
        when(p.getCategory()).thenReturn("Архітектура");
        when(p.getObjectType()).thenReturn(objectType);
        when(p.getPhotoUrlsRaw()).thenReturn(photosRaw);
        when(p.getPhotoUrl()).thenReturn(photosRaw == null ? null : photosRaw.split("\\|")[0]);
        when(p.getLatitude()).thenReturn(49.8418);
        when(p.getLongitude()).thenReturn(24.0316);
        when(p.getDistanceMeters()).thenReturn(42.5);
        when(p.getBearingDegrees()).thenReturn(90.0);
        when(p.getVisibilityRadiusMeters()).thenReturn(150.0);
        return p;
    }

    @Test
    void listsAllLandmarksWithCoordinatesAndPrimaryPhoto() throws Exception {
        when(landmarkRepository.findAll()).thenReturn(List.of(
                landmark(1L, "Ратуша", 24.0316, 49.8418, "https://cdn/1/a.jpg", "https://cdn/1/b.jpg"),
                landmark(2L, "Опера", 24.0263, 49.8440)
        ));

        mvc.perform(get("/api/landmarks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].name").value("Ратуша"))
                .andExpect(jsonPath("$[0].latitude").value(49.8418))
                .andExpect(jsonPath("$[0].longitude").value(24.0316))
                .andExpect(jsonPath("$[0].photoUrl").value("https://cdn/1/a.jpg"))
                .andExpect(jsonPath("$[0].photoUrls", hasSize(2)))
                .andExpect(jsonPath("$[0].objectType").value("BUILDING"))
                .andExpect(jsonPath("$[1].photoUrl").value(nullValue()))
                .andExpect(jsonPath("$[1].photoUrls", hasSize(0)));
    }

    @Test
    void nearbyUsesDefaultRadiusAndMapsProjection() throws Exception {
        // Build mocks first: creating stubs inside another when(...) is not allowed.
        List<NearbyLandmarkProjection> rows = List.of(
                projection(1L, "Ратуша", "BUILDING", "https://cdn/a.jpg|https://cdn/b.jpg"),
                projection(2L, "Пам'ятник", "MONUMENT", null),
                projection(3L, "Без типу", null, "")
        );
        when(landmarkRepository.findNearbyLandmarks(49.84, 24.03, 500.0)).thenReturn(rows);

        mvc.perform(get("/api/landmarks/nearby").param("lat", "49.84").param("lng", "24.03"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].photoUrls", hasSize(2)))
                .andExpect(jsonPath("$[0].photoUrls[1]").value("https://cdn/b.jpg"))
                .andExpect(jsonPath("$[0].distanceMeters").value(42.5))
                .andExpect(jsonPath("$[0].bearingDegrees").value(90.0))
                .andExpect(jsonPath("$[1].objectType").value("MONUMENT"))
                .andExpect(jsonPath("$[1].photoUrls", hasSize(0)))
                .andExpect(jsonPath("$[2].objectType").value("BUILDING"))
                .andExpect(jsonPath("$[2].photoUrls", hasSize(0)));
    }

    @Test
    void allLandmarksInEnglishUseTranslationsWithUkrainianFallback() throws Exception {
        Landmark translated = landmark(1L, "Ратуша", 24.0316, 49.8418);
        translated.setNameEn("City Hall");
        translated.setDescriptionEn("On Market Square");
        translated.setArchitectureStyleEn("Baroque");
        translated.setCategoryEn("Architecture");
        Landmark untranslated = landmark(2L, "Опера", 24.0263, 49.8440);
        untranslated.setNameEn(" ");
        when(landmarkRepository.findAll()).thenReturn(List.of(translated, untranslated));

        mvc.perform(get("/api/landmarks").param("lang", "en"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("City Hall"))
                .andExpect(jsonPath("$[0].description").value("On Market Square"))
                .andExpect(jsonPath("$[0].architectureStyle").value("Baroque"))
                .andExpect(jsonPath("$[0].category").value("Architecture"))
                .andExpect(jsonPath("$[0].fullDescription").value("Повний опис Ратуша"))
                .andExpect(jsonPath("$[1].name").value("Опера"));

        mvc.perform(get("/api/landmarks"))
                .andExpect(jsonPath("$[0].name").value("Ратуша"));
    }

    @Test
    void nearbyInEnglishPicksEnglishProjectionFields() throws Exception {
        NearbyLandmarkProjection p = projection(1L, "Ратуша", "BUILDING", null);
        when(p.getNameEn()).thenReturn("City Hall");
        when(p.getCategoryEn()).thenReturn("Architecture");
        List<NearbyLandmarkProjection> rows = List.of(p);
        when(landmarkRepository.findNearbyLandmarks(49.84, 24.03, 500.0)).thenReturn(rows);

        mvc.perform(get("/api/landmarks/nearby").param("lat", "49.84").param("lng", "24.03").param("lang", "en"))
                .andExpect(jsonPath("$[0].name").value("City Hall"))
                .andExpect(jsonPath("$[0].category").value("Architecture"))
                .andExpect(jsonPath("$[0].description").value("desc"));

        mvc.perform(get("/api/landmarks/nearby").param("lat", "49.84").param("lng", "24.03").param("lang", "uk"))
                .andExpect(jsonPath("$[0].name").value("Ратуша"))
                .andExpect(jsonPath("$[0].category").value("Архітектура"));
    }

    @Test
    void nearbyPassesCustomRadius() throws Exception {
        mvc.perform(get("/api/landmarks/nearby").param("lat", "1").param("lng", "2").param("radius", "50000"))
                .andExpect(status().isOk());
        verify(landmarkRepository).findNearbyLandmarks(1.0, 2.0, 50000.0);
    }

    @Test
    void nearbyRequiresCoordinates() throws Exception {
        mvc.perform(get("/api/landmarks/nearby").param("lat", "49.84"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/landmarks/nearby").param("lat", "abc").param("lng", "24"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void uploadDelegatesToMediaService() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "a.jpg", "image/jpeg", new byte[]{1, 2, 3});
        Landmark updated = landmark(1L, "Ратуша", 24.0316, 49.8418, "https://cdn/landmarks/1/x.jpg");
        when(landmarkMediaService.uploadLandmarkPhoto(eq(1L), any())).thenReturn(updated);

        mvc.perform(multipart("/api/landmarks/1/photo").file(file))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photoUrl").value("https://cdn/landmarks/1/x.jpg"));
    }

    @Test
    void uploadErrorsKeepTheirStatus() throws Exception {
        MockMultipartFile gif = new MockMultipartFile("file", "a.gif", "image/gif", new byte[]{1});
        when(landmarkMediaService.uploadLandmarkPhoto(eq(1L), any()))
                .thenThrow(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Дозволені лише зображення"));

        mvc.perform(multipart("/api/landmarks/1/photo").file(gif))
                .andExpect(status().isBadRequest());
    }

    @Test
    void deleteSinglePhotoByUrl() throws Exception {
        when(landmarkMediaService.deleteLandmarkPhoto(1L, "https://cdn/a.jpg"))
                .thenReturn(landmark(1L, "Ратуша", 24.0316, 49.8418));

        mvc.perform(delete("/api/landmarks/1/photo").param("url", "https://cdn/a.jpg"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photoUrls", hasSize(0)));
    }

    @Test
    void deleteWithoutUrlRemovesAllPhotos() throws Exception {
        when(landmarkMediaService.deleteLandmarkPhoto(eq(1L), isNull()))
                .thenReturn(landmark(1L, "Ратуша", 24.0316, 49.8418));

        mvc.perform(delete("/api/landmarks/1/photo")).andExpect(status().isOk());
        verify(landmarkMediaService).deleteLandmarkPhoto(eq(1L), isNull());
    }

    @Test
    void s3PhotosEndpointReturnsServiceResult() throws Exception {
        when(landmarkMediaService.listAllS3LandmarkPhotos()).thenReturn(List.of(
                new LandmarkMediaService.S3PhotoInfo(1L, "landmarks/1/a.jpg", "https://cdn/landmarks/1/a.jpg")
        ));

        mvc.perform(get("/api/landmarks/s3-photos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].landmarkId").value(1))
                .andExpect(jsonPath("$[0].key").value("landmarks/1/a.jpg"));
    }
}
